// KFIT — notifications de Stripe (webhook). Appelé par Stripe, sans session utilisateur : chaque message
// est authentifié par sa signature (secrets STRIPE_WEBHOOK_SECRET et, pour les comptes des coachs,
// STRIPE_CONNECT_WEBHOOK_SECRET). Seul ce webhook marque une séance comme payée, et une identité comme vérifiée.
import { identityKey, liveAllowed, saveAccountState, serverClient, stripeAs } from "./stripe.ts";

const TOLERANCE_S = 300;
const enc = new TextEncoder();

async function hmacHex(secret: string, payload: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verify(payload: string, header: string | null) {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || sigs.length === 0 || Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE_S) return false;
  const secrets = [Deno.env.get("STRIPE_WEBHOOK_SECRET"), Deno.env.get("STRIPE_CONNECT_WEBHOOK_SECRET")].filter(Boolean) as string[];
  for (const secret of secrets) {
    const expected = await hmacHex(secret, `${t}.${payload}`);
    if (sigs.some((s) => safeEqual(s, expected))) return true;
  }
  return false;
}

const ok = (body: Record<string, unknown> = { received: true }) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const payload = await req.text();
  if (!(await verify(payload, req.headers.get("Stripe-Signature")))) return new Response("invalid signature", { status: 400 });

  const event = JSON.parse(payload);
  if (event.livemode && !liveAllowed()) return ok({ ignored: "live_mode_blocked" });
  const server = serverClient();

  const { data: seen } = await server.from("payment_events").select("id").eq("id", event.id).maybeSingle();
  if (seen) return ok({ duplicate: true });

  const obj = event.data?.object ?? {};
  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        if (obj.payment_status === "paid") await markPaid(obj);
        break;
      case "checkout.session.async_payment_failed":
        await server.from("payments").update({ status: "failed" }).eq("checkout_id", obj.id).eq("status", "pending");
        break;
      case "checkout.session.expired":
        await server.from("payments").update({ status: "cancelled" }).eq("checkout_id", obj.id).eq("status", "pending");
        break;
      case "charge.refunded":
        if (obj.payment_intent) {
          await server.from("payments").update({
            status: obj.refunded ? "refunded" : "partially_refunded", refunded_cents: obj.amount_refunded ?? 0,
          }).eq("provider_payment_id", obj.payment_intent);
        }
        break;
      case "account.updated":
        await saveAccountState(server, obj);
        break;
      case "identity.verification_session.verified":
        await identityVerified(obj);
        break;
      case "identity.verification_session.processing":
        await identityStatus(obj, "processing");
        break;
      case "identity.verification_session.requires_input":
        await identityStatus(obj, "requires_input", obj.last_error?.code ?? null);
        break;
      case "identity.verification_session.canceled":
        await identityStatus(obj, "canceled");
        break;
    }
  } catch (e) {
    console.error("webhook processing failed", event.type, e);
    return new Response("processing failed", { status: 500 }); // Stripe renverra le message plus tard
  }

  await server.from("payment_events").insert({ id: event.id, type: event.type, livemode: !!event.livemode });
  return ok();

  /** Suivi d'une vérification d'identité (seule la session enregistrée pour cet utilisateur compte). */
  async function identityStatus(session: any, status: string, error: string | null = null) {
    await server.from("identity_verifications").update({ status, last_error: error, updated_at: new Date().toISOString() })
      .eq("session_id", session.id).neq("status", "verified");
    if (status === "requires_input" && error) {
      const { data: row } = await server.from("identity_verifications").select("user_id").eq("session_id", session.id).maybeSingle();
      if (row) await server.from("notifications").insert({ user_id: row.user_id, kind: "identity_failed", payload: { reason: error } });
    }
  }

  /**
   * Identité vérifiée par Stripe (pièce authentique + selfie en direct du même visage) :
   * le selfie vérifié devient la photo de profil, qui correspond donc forcément à la pièce d'identité.
   */
  async function identityVerified(session: any) {
    const { data: row } = await server.from("identity_verifications").select("user_id, session_id")
      .eq("session_id", session.id).maybeSingle();
    if (!row || session.metadata?.kfit_user_id !== row.user_id) {
      console.error("unknown identity session", session.id);
      return;
    }
    const key = identityKey();
    if (!key) throw new Error("STRIPE_IDENTITY_KEY missing"); // Stripe renverra le message une fois la clé ajoutée
    const full = await stripeAs(key, "GET", `identity/verification_sessions/${session.id}`, { expand: ["last_verification_report"] });
    const report = full.last_verification_report;
    const fileId = report?.selfie?.status === "verified" ? report.selfie.selfie : null;
    if (full.status !== "verified" || report?.document?.status !== "verified" || !fileId) {
      console.error("identity session not fully verified", session.id);
      return;
    }
    const res = await fetch(`https://files.stripe.com/v1/files/${fileId}/contents`, { headers: { Authorization: `Bearer ${key}` } });
    if (!res.ok) throw new Error(`selfie download failed (${res.status})`);
    const type = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0].trim();
    const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
    const path = `${row.user_id}/${session.id}.${ext}`;
    const bytes = new Uint8Array(await res.arrayBuffer());
    const { error: upErr } = await server.storage.from("profile-photos").upload(path, bytes, { contentType: type, upsert: true });
    if (upErr) throw upErr;

    const { data: before } = await server.from("users").select("avatar_path").eq("id", row.user_id).single();
    const now = new Date().toISOString();
    const { error: uErr } = await server.from("users").update({ avatar_path: path, identity_verified_at: now }).eq("id", row.user_id);
    if (uErr) throw uErr;
    await server.from("identity_verifications").update({ status: "verified", last_error: null, verified_at: now, updated_at: now })
      .eq("session_id", session.id);
    if (before?.avatar_path && before.avatar_path !== path) await server.storage.from("profile-photos").remove([before.avatar_path]);
    await server.from("notifications").insert({ user_id: row.user_id, kind: "identity_verified", payload: {} });
  }

  async function markPaid(session: any) {
    const { data: rows, error } = await server.from("payments").update({
      status: "captured", provider_payment_id: session.payment_intent, paid_at: new Date().toISOString(),
    }).eq("checkout_id", session.id).in("status", ["pending", "cancelled", "failed"]).select("booking_id, user_id");
    if (error?.code === "23505") {
      // La séance était déjà payée par une autre page de paiement : à rembourser depuis le tableau de bord Stripe.
      console.error("double payment for checkout", session.id, "payment_intent", session.payment_intent);
      return;
    }
    if (error) throw error;
    for (const p of rows ?? []) {
      const { data: b } = await server.from("bookings").select("coach_id").eq("id", p.booking_id).single();
      const notes = [{ user_id: p.user_id, kind: "payment_confirmed", payload: { booking_id: p.booking_id } }];
      if (b) notes.push({ user_id: b.coach_id, kind: "payment_received", payload: { booking_id: p.booking_id } });
      await server.from("notifications").insert(notes);
    }
  }
});
