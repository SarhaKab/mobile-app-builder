// Données de l'espace client lues et écrites directement dans Supabase (règles RLS) :
// consentements, objectif, données de santé, progrès, tableau de bord, réservations.
// Remplace les appels à l'ancien serveur hébergé par Emergent.
import { Goal } from "@/src/home";
import { supabase } from "@/src/supabase";

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

// ----------------------------------------------------------------- consentements
export type Purpose = "ai_assistant" | "health_data" | "geolocation";
export const PURPOSES: Purpose[] = ["ai_assistant", "health_data", "geolocation"];
// À incrémenter quand le texte d'information change : les utilisateurs devront redonner leur accord.
export const CONSENT_VERSION = "2026-12-v1";

/** Dernière décision de l'utilisateur pour chaque finalité (version courante uniquement). */
export async function getConsents(userId: string): Promise<Record<Purpose, boolean>> {
  const rows = unwrap<{ purpose: Purpose; granted: boolean; version: string }[]>(await supabase.from("consents")
    .select("purpose, granted, version").eq("user_id", userId).order("created_at", { ascending: false }));
  const out = { ai_assistant: false, health_data: false, geolocation: false };
  for (const p of PURPOSES) {
    const last = rows.find((r) => r.purpose === p);
    out[p] = !!last && last.granted && last.version === CONSENT_VERSION;
  }
  return out;
}
export const setConsent = async (userId: string, purpose: Purpose, granted: boolean) =>
  unwrap(await supabase.from("consents").insert({ user_id: userId, purpose, version: CONSENT_VERSION, granted }).select("id").single());

// ----------------------------------------------------------------- objectif et données de santé
export async function getGoal(userId: string): Promise<Goal | undefined> {
  const row = unwrap<{ goals: Goal[] } | null>(await supabase.from("client_profiles").select("goals").eq("user_id", userId).maybeSingle());
  return row?.goals?.[0];
}
export const setGoal = async (userId: string, goal: Goal) =>
  unwrap(await supabase.from("client_profiles").upsert({ user_id: userId, goals: [goal], updated_at: new Date().toISOString() }));

export async function getAllergies(userId: string): Promise<string[]> {
  const row = unwrap<{ allergies: string[] } | null>(await supabase.from("client_health_data").select("allergies").eq("user_id", userId).maybeSingle());
  return row?.allergies ?? [];
}
/** Exige le consentement « health_data » (vérifié par la base). */
export const setAllergies = async (userId: string, allergies: string[]) =>
  unwrap(await supabase.from("client_health_data").upsert({ user_id: userId, allergies, updated_at: new Date().toISOString() }));

// ----------------------------------------------------------------- progrès
export type ProgressEntry = { id: string; measured_at: string; weight_kg: number | null; body_fat_pct: number | null; note: string | null };
export const listProgress = async (userId: string) =>
  unwrap<ProgressEntry[]>(await supabase.from("progress_entries").select("id, measured_at, weight_kg, body_fat_pct, note")
    .eq("user_id", userId).order("measured_at", { ascending: false }).limit(60));
export const addProgress = async (userId: string, weight: number, fat: number | null, note: string | null) =>
  unwrap<ProgressEntry>(await supabase.from("progress_entries").insert({ user_id: userId, weight_kg: weight, body_fat_pct: fat, note })
    .select("id, measured_at, weight_kg, body_fat_pct, note").single());
export const deleteProgress = async (id: string) =>
  unwrap(await supabase.from("progress_entries").delete().eq("id", id).select("id"));

// ----------------------------------------------------------------- réservations (KFIT ON DEMAND)
export type BookingStatus = "confirmed" | "in_progress" | "completed" | "cancelled_by_client" | "cancelled_by_coach"
  | "cancelled_by_admin" | "no_show" | "disputed";
export type Booking = {
  id: string; starts_at: string; ends_at: string; duration_minutes: number; session_price_cents: number; currency: string;
  status: BookingStatus; coach: { display_name: string } | null;
};
const BOOKING_COLS = "id, starts_at, ends_at, duration_minutes, session_price_cents, currency, status, coach:coach_profiles(display_name)";
export const listMyBookings = async (userId: string) =>
  unwrap<Booking[]>(await supabase.from("bookings").select(BOOKING_COLS).eq("client_id", userId)
    .order("starts_at", { ascending: false }).limit(50) as any);
export const cancelBooking = async (id: string) =>
  unwrap(await supabase.rpc("cancel_booking", { p_booking: id, p_reason: null }));

// ----------------------------------------------------------------- tableau de bord
export async function dashboardStats(userId: string) {
  const [weight, plan, next] = await Promise.all([
    supabase.from("progress_entries").select("weight_kg").eq("user_id", userId).not("weight_kg", "is", null)
      .order("measured_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("nutrition_plans").select("plan").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("bookings").select(BOOKING_COLS).eq("client_id", userId).in("status", ["confirmed", "in_progress"])
      .gte("ends_at", new Date().toISOString()).order("starts_at").limit(1).maybeSingle(),
  ]);
  return {
    weight: (weight.data?.weight_kg as number | undefined) ?? null,
    calories: ((plan.data?.plan as any)?.calories as number | undefined) ?? null,
    nextBooking: (next.data as Booking | null) ?? null,
  };
}

/** Date et heure lisibles dans la langue de l'utilisateur. */
export const formatDateTime = (iso: string, lang: string) =>
  new Date(iso).toLocaleString(lang, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
