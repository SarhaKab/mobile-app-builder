// Paiement des séances — appels à la fonction Supabase « payments » (Stripe Connect, compte FlexBridge).
// Aucune donnée de carte ne passe par l'application : le paiement se fait sur la page sécurisée de Stripe,
// et seule la confirmation signée de Stripe (webhook) marque une séance comme payée.
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { supabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/src/supabase";

export const PAY_ERRORS = ["payments_not_configured", "live_mode_blocked", "payments_disabled", "unauthorized", "not_found",
  "coach_not_ready", "already_paid", "not_payable", "invalid_input", "stripe_failed"] as const;
export type PayErrorCode = (typeof PAY_ERRORS)[number];

export class PayError extends Error {
  constructor(public code: PayErrorCode) { super(code); }
}
export const payErrorKey = (e: unknown) => `payErr_${e instanceof PayError ? e.code : "stripe_failed"}`;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new PayError("unauthorized");
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/payments`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new PayError("stripe_failed");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new PayError(PAY_ERRORS.includes(data?.error) ? data.error : "stripe_failed");
  return data as T;
}

/** Ouvre une page Stripe : même onglet sur le web (Stripe y ramène ensuite), navigateur intégré sur téléphone. */
export async function openStripePage(url: string) {
  if (Platform.OS === "web") {
    window.location.assign(url);
    return;
  }
  await WebBrowser.openBrowserAsync(url);
}

// ------------------------------------------------------------------ coach
export type CoachPayState = { state: "none" | "incomplete" | "active"; details_submitted?: boolean; payouts_enabled?: boolean; livemode?: boolean };
export const coachPaymentStatus = () => call<CoachPayState>({ action: "coach_status" });
export const coachOnboardingUrl = async () => (await call<{ url: string }>({ action: "coach_onboard" })).url;
export const coachDashboardUrl = async () => (await call<{ url: string }>({ action: "coach_dashboard" })).url;

// ------------------------------------------------------------------ client
export const checkoutUrl = async (bookingId: string) => (await call<{ url: string }>({ action: "checkout", booking_id: bookingId })).url;

export type PaymentState = "paid" | "refunded" | "pending" | "unpaid";
/** État de paiement de plusieurs séances (client, coach ou équipe). */
export async function paymentStates(bookingIds: string[]): Promise<Record<string, PaymentState>> {
  if (bookingIds.length === 0) return {};
  const { data, error } = await supabase.rpc("booking_payment_states", { p_bookings: bookingIds });
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((r: { booking_id: string; state: PaymentState }) => [r.booking_id, r.state]));
}

/** Paiement en ligne ouvert sur ce marché (drapeau online_payments). */
export async function onlinePaymentsEnabled(market: string) {
  const { data } = await supabase.rpc("feature_enabled", { p_key: "online_payments", p_market: market });
  return data === true;
}
