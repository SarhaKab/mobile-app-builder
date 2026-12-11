// KFIT — notifications de Stripe (webhook). Appelé par Stripe, sans session utilisateur : chaque message
// est authentifié par sa signature (secrets STRIPE_WEBHOOK_SECRET et, pour les comptes des coachs,
// STRIPE_CONNECT_WEBHOOK_SECRET). Seul ce webhook marque une séance comme payée.
import { liveAllowed, saveAccountState, serverClient } from "./stripe.ts";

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
    }
  } catch (e) {
    console.error("webhook processing failed", event.type, e);
    return new Response("processing failed", { status: 500 }); // Stripe renverra le message plus tard
  }

  await server.from("payment_events").insert({ id: event.id, type: event.type, livemode: !!event.livemode });
  return ok();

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
