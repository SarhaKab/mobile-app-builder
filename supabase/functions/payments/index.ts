// KFIT — paiements des séances (Stripe Connect, compte plateforme FlexBridge).
//
// Actions (POST { action, ... }) :
//  - coach_status    : état du compte Stripe du coach (actualisé auprès de Stripe) ;
//  - coach_onboard   : crée au besoin le compte Stripe du coach et renvoie le lien d'inscription Stripe ;
//  - coach_dashboard : lien vers l'espace Stripe du coach (virements, paiements reçus) ;
//  - checkout        : page de paiement Stripe d'une séance confirmée (réservée au client de la séance).
// L'argent va au coach (on_behalf_of + transfer_data) ; commission KFIT = booking_fee_bps() (0 tant que non validée).
import {
  appUrl, CORS, fail, json, keyIsLive, PayFailure, saveAccountState, serverClient, stripe, stripeKey, userContext,
} from "./stripe.ts";

const LOCALES = new Set(["fr", "en", "es"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "invalid_input");
  const ctx = await userContext(req);
  if (!ctx) return fail(401, "unauthorized");
  const body = await req.json().catch(() => ({}));
  const server = serverClient();

  try {
    switch (body?.action) {
      case "coach_status": return json(200, await coachStatus(ctx.userId));
      case "coach_onboard": return json(200, await coachOnboard(ctx.userId, ctx.email));
      case "coach_dashboard": return json(200, await coachDashboard(ctx.userId));
      case "checkout": return json(200, await checkout(ctx, String(body.booking_id ?? "")));
      default: return fail(400, "invalid_input");
    }
  } catch (e) {
    if (e instanceof PayFailure) return fail(e.status, e.code);
    console.error("payments error", e);
    return fail(500, "stripe_failed");
  }

  // ------------------------------------------------------------------ coach
  async function approvedCoach(userId: string) {
    const { data: coach } = await server.from("coach_profiles").select("user_id, status, market_code, display_name")
      .eq("user_id", userId).maybeSingle();
    if (!coach || coach.status !== "approved") throw new PayFailure("unauthorized", 403);
    return coach;
  }

  async function coachStatus(userId: string) {
    await approvedCoach(userId);
    const { data: acc } = await server.from("coach_payment_accounts").select("*").eq("coach_id", userId).maybeSingle();
    if (!acc) return { state: "none" };
    const account = await stripe("GET", `accounts/${acc.account_id}`);
    await saveAccountState(server, account);
    const active = account.charges_enabled && account.payouts_enabled;
    return {
      state: active ? "active" : "incomplete",
      details_submitted: !!account.details_submitted, charges_enabled: !!account.charges_enabled,
      payouts_enabled: !!account.payouts_enabled, livemode: acc.livemode,
    };
  }

  async function coachOnboard(userId: string, email: string | null) {
    const coach = await approvedCoach(userId);
    const { data: enabled } = await server.rpc("feature_enabled", { p_key: "online_payments", p_market: coach.market_code });
    if (enabled !== true) throw new PayFailure("payments_disabled", 403);
    const live = keyIsLive(stripeKey());

    let { data: acc } = await server.from("coach_payment_accounts").select("*").eq("coach_id", userId).maybeSingle();
    if (acc && acc.livemode !== live) throw new PayFailure("payments_not_configured", 409); // compte créé dans l'autre mode
    if (!acc) {
      const { data: market } = await server.from("markets").select("country_code").eq("code", coach.market_code).single();
      // Compte Express (controller properties) : FlexBridge paie les frais Stripe et porte le risque des litiges,
      // Stripe vérifie l'identité du coach et gère ses virements.
      const account = await stripe("POST", "accounts", {
        country: market?.country_code ?? "FR",
        email: email ?? undefined,
        business_type: "individual",
        controller: {
          stripe_dashboard: { type: "express" },
          fees: { payer: "application" },
          losses: { payments: "application" },
          requirement_collection: "stripe",
        },
        capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
        business_profile: { mcc: "7997", product_description: "Séances de coaching sportif réservées sur KFIT" },
        metadata: { kfit_user_id: userId, kfit_market: coach.market_code },
      }, `kfit-coach-account-${userId}-${live ? "live" : "test"}`);
      const { data: row, error } = await server.from("coach_payment_accounts").insert({
        coach_id: userId, account_id: account.id, livemode: !!account.livemode,
      }).select("*").single();
      if (error) throw error;
      acc = row;
    }
    const link = await stripe("POST", "account_links", {
      account: acc.account_id,
      refresh_url: `${appUrl()}/pro/payments?refresh=1`,
      return_url: `${appUrl()}/pro/payments?done=1`,
      type: "account_onboarding",
    });
    return { url: link.url };
  }

  async function coachDashboard(userId: string) {
    await approvedCoach(userId);
    const { data: acc } = await server.from("coach_payment_accounts").select("account_id, details_submitted")
      .eq("coach_id", userId).maybeSingle();
    if (!acc?.details_submitted) throw new PayFailure("coach_not_ready", 409);
    const link = await stripe("POST", `accounts/${acc.account_id}/login_links`, {});
    return { url: link.url };
  }

  // ------------------------------------------------------------------ client
  async function checkout(c: { db: any; userId: string; email: string | null }, bookingId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(bookingId)) throw new PayFailure("invalid_input");
    // Lecture avec les droits du client : il ne voit que ses propres séances.
    const { data: b } = await c.db.from("bookings")
      .select("id, client_id, coach_id, market_code, starts_at, duration_minutes, session_price_cents, currency, status")
      .eq("id", bookingId).maybeSingle();
    if (!b || b.client_id !== c.userId) throw new PayFailure("not_found", 404);
    if (b.status !== "confirmed" || new Date(b.starts_at).getTime() <= Date.now()) throw new PayFailure("not_payable", 409);
    const { data: enabled } = await server.rpc("feature_enabled", { p_key: "online_payments", p_market: b.market_code });
    if (enabled !== true) throw new PayFailure("payments_disabled", 403);
    const live = keyIsLive(stripeKey());

    const { data: existing } = await server.from("payments").select("id, status, checkout_id")
      .eq("booking_id", b.id).in("status", ["pending", "authorized", "captured"]);
    if ((existing ?? []).some((p: any) => p.status !== "pending")) throw new PayFailure("already_paid", 409);
    // Une page de paiement encore ouverte est réutilisée (pas de double encaissement).
    for (const p of existing ?? []) {
      if (!p.checkout_id) continue;
      const session = await stripe("GET", `checkout/sessions/${p.checkout_id}`);
      if (session.status === "open") return { url: session.url };
      if (session.status === "complete") throw new PayFailure("already_paid", 409);
      await server.from("payments").update({ status: "cancelled" }).eq("id", p.id).eq("status", "pending");
    }

    const { data: acc } = await server.from("coach_payment_accounts").select("account_id, charges_enabled, livemode")
      .eq("coach_id", b.coach_id).maybeSingle();
    if (!acc?.charges_enabled || acc.livemode !== live) throw new PayFailure("coach_not_ready", 409);

    const [{ data: bps }, { data: coach }, { data: profile }] = await Promise.all([
      server.rpc("booking_fee_bps", { p_market: b.market_code }),
      server.from("coach_profiles").select("display_name").eq("user_id", b.coach_id).single(),
      server.from("users").select("lang").eq("id", c.userId).single(),
    ]);
    const fee = Math.round((b.session_price_cents * (Number(bps) || 0)) / 10000);
    const lang = LOCALES.has(profile?.lang) ? profile.lang : "fr";
    const when = new Date(b.starts_at).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });

    const session = await stripe("POST", "checkout/sessions", {
      mode: "payment",
      locale: lang,
      client_reference_id: b.id,
      customer_email: c.email ?? undefined,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: String(b.currency).trim().toLowerCase(),
          unit_amount: b.session_price_cents,
          product_data: { name: "KFIT — coaching", description: `${coach?.display_name ?? ""} · ${when} · ${b.duration_minutes} min` },
        },
      }],
      payment_intent_data: {
        on_behalf_of: acc.account_id,
        transfer_data: { destination: acc.account_id },
        application_fee_amount: fee > 0 ? fee : undefined,
        metadata: { booking_id: b.id, kfit_client_id: c.userId },
      },
      metadata: { booking_id: b.id },
      success_url: `${appUrl()}/booking?paid=1`,
      cancel_url: `${appUrl()}/booking?paid=0`,
    });

    const { error } = await server.from("payments").insert({
      user_id: c.userId, booking_id: b.id, amount_cents: b.session_price_cents, currency: b.currency,
      status: "pending", provider: "stripe", checkout_id: session.id, application_fee_cents: fee, livemode: !!session.livemode,
    });
    if (error) throw error;
    return { url: session.url };
  }
});
