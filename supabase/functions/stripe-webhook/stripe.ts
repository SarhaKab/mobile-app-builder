// Outils Stripe communs (copie identique dans payments/, identity/ et stripe-webhook/).
// Compte plateforme : FlexBridge. La clé secrète vit uniquement dans les secrets Supabase (STRIPE_SECRET_KEY),
// jamais dans l'application. Phase de test : une clé réelle (sk_live_/rk_live_) est refusée tant que le secret
// STRIPE_ALLOW_LIVE n'est pas mis à « true ».
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Codes d'erreur traduits côté application (clés payErr_*).
export type PayError =
  | "payments_not_configured" | "live_mode_blocked" | "payments_disabled" | "unauthorized" | "not_found"
  | "coach_not_ready" | "already_paid" | "not_payable" | "invalid_input" | "stripe_failed"
  | "identity_not_configured";
export const fail = (status: number, code: PayError) => json(status, { error: code });

export class PayFailure extends Error {
  constructor(public code: PayError, public status = 400) { super(code); }
}

export const liveAllowed = () => Deno.env.get("STRIPE_ALLOW_LIVE") === "true";

/** Clé secrète Stripe, ou une erreur explicite (absente, ou réelle alors que le mode réel n'est pas autorisé). */
export function stripeKey(): string {
  const key = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  if (!key) throw new PayFailure("payments_not_configured", 503);
  if (key.includes("_live_") && !liveAllowed()) throw new PayFailure("live_mode_blocked", 503);
  return key;
}
export const keyIsLive = (key: string) => key.includes("_live_");

/** Paramètres imbriqués au format attendu par l'API Stripe v1 (a[b][c]=valeur). */
function encode(params: Record<string, unknown>, prefix = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object" && !Array.isArray(v)) encode(v as Record<string, unknown>, key, out);
    else if (Array.isArray(v)) v.forEach((x, i) => out.append(`${key}[${i}]`, String(x)));
    else out.append(key, String(v));
  }
  return out;
}

/** Appel à l'API Stripe v1. */
export const stripe = (method: "GET" | "POST", path: string, params?: Record<string, unknown>, idempotencyKey?: string) =>
  stripeAs(stripeKey(), method, path, params, idempotencyKey);

/** Clé restreinte Stripe Identity (secret STRIPE_IDENTITY_KEY) : seule clé autorisée à lire le selfie vérifié. */
export const identityKey = () => Deno.env.get("STRIPE_IDENTITY_KEY") ?? "";

/** Appel à l'API Stripe v1 avec une clé donnée. */
export async function stripeAs(key: string, method: "GET" | "POST", path: string, params?: Record<string, unknown>, idempotencyKey?: string) {
  if (key.includes("_live_") && !liveAllowed()) throw new PayFailure("live_mode_blocked", 503);
  const body = params ? encode(params).toString() : undefined;
  const url = method === "GET" && body ? `https://api.stripe.com/v1/${path}?${body}` : `https://api.stripe.com/v1/${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: method === "POST" ? body : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("stripe error", path, res.status, data?.error?.code, data?.error?.message);
    throw new PayFailure("stripe_failed", 502);
  }
  return data;
}

/** Adresse publique de l'application (retours de Stripe après paiement ou inscription). */
export const appUrl = () => (Deno.env.get("APP_URL") || "https://mobile-app-builder-zeta.vercel.app").replace(/\/+$/, "");

/** Client agissant avec les droits de l'utilisateur connecté (les règles RLS s'appliquent). */
export async function userContext(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data, error } = await db.auth.getUser(auth.slice(7));
  if (error || !data.user) return null;
  return { db, userId: data.user.id, email: data.user.email ?? null };
}

/** Client serveur : seules ces fonctions écrivent les comptes de paiement et l'état des paiements. */
export const serverClient = (): SupabaseClient =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

/** Met à jour l'état du compte Stripe d'un coach à partir de l'objet Account renvoyé par Stripe. */
export async function saveAccountState(server: SupabaseClient, account: any) {
  await server.from("coach_payment_accounts").update({
    details_submitted: !!account.details_submitted,
    charges_enabled: !!account.charges_enabled,
    payouts_enabled: !!account.payouts_enabled,
    requirements_due: account.requirements?.currently_due ?? [],
    updated_at: new Date().toISOString(),
  }).eq("account_id", account.id);
}
