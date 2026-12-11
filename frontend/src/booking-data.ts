// KFIT ON DEMAND — recherche d'un coach, demande de séance, missions proposées aux coachs.
//
// Les règles sont appliquées par la base (RLS + fonctions) :
//  - search_coaches : seuls les coachs validés, non en pause, du marché, dans la zone ;
//  - create_mission_offers : proposition aux coachs disponibles sur le créneau (jour et heures) ;
//  - respond_to_offer : seul le coach concerné accepte ; l'acceptation crée la réservation.
import { supabase } from "@/src/supabase";

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

// ----------------------------------------------------------------- côté client
export type CoachResult = {
  coach_id: string; display_name: string; headline: string | null; photo_path: string | null; specialties: string[];
  hourly_rate_cents: number; currency: string; rating_avg: number | null; rating_count: number;
  sessions_completed: number; distance_km: number;
};

export const searchCoaches = async (lat: number, lng: number, market: string) =>
  unwrap<CoachResult[] | null>(await supabase.rpc("search_coaches", { p_lat: lat, p_lng: lng, p_market: market, p_specialty: null })) ?? [];

export type NewRequest = {
  clientId: string; market: string; coachId: string; startsAt: Date; durationMinutes: number;
  address: string | null; note: string | null; lat: number; lng: number;
};

/** Crée la demande puis la propose au coach choisi. Erreur « coach_unavailable » si le créneau ne lui convient pas. */
export async function requestSession(r: NewRequest) {
  const row = unwrap<{ id: string }>(await supabase.from("service_requests").insert({
    client_id: r.clientId, market_code: r.market, preferred_coach_id: r.coachId,
    starts_at: r.startsAt.toISOString(), duration_minutes: r.durationMinutes,
    address_text: r.address, goal_note: r.note,
  }).select("id").single());
  const count = unwrap<number | null>(await supabase.rpc("create_mission_offers", { p_request: row.id, p_lat: r.lat, p_lng: r.lng }));
  if (!count) {
    // Personne à qui proposer la séance : la demande est fermée pour ne pas rester en attente.
    await supabase.from("service_requests").update({ status: "cancelled" }).eq("id", row.id);
    throw new Error("coach_unavailable");
  }
  return row.id;
}

export type PendingRequest = {
  id: string; starts_at: string; duration_minutes: number; status: string;
  preferred_coach: { display_name: string } | null;
};
export const listOpenRequests = async (clientId: string) =>
  unwrap<PendingRequest[]>(await supabase.from("service_requests")
    .select("id, starts_at, duration_minutes, status, preferred_coach:coach_profiles(display_name)")
    .eq("client_id", clientId).eq("status", "open").order("starts_at") as any);
export const cancelRequest = async (id: string) =>
  unwrap(await supabase.from("service_requests").update({ status: "cancelled" }).eq("id", id).select("id"));

// ----------------------------------------------------------------- côté coach
export type MissionOffer = {
  id: string; status: string; distance_km: number | null; offered_at: string; expires_at: string | null;
  request: { starts_at: string; duration_minutes: number; address_text: string | null; goal_note: string | null } | null;
};
export const listOffers = async (coachId: string) =>
  unwrap<MissionOffer[]>(await supabase.from("mission_offers")
    .select("id, status, distance_km, offered_at, expires_at, request:service_requests(starts_at, duration_minutes, address_text, goal_note)")
    .eq("coach_id", coachId).eq("status", "offered").order("offered_at", { ascending: false }).limit(50) as any);

/** Accepter crée la réservation (et prévient le client) ; refuser n'a aucune conséquence pour le coach. */
export const respondToOffer = async (id: string, accept: boolean) =>
  unwrap(await supabase.rpc("respond_to_offer", { p_offer: id, p_accept: accept }));

export type CoachBooking = {
  id: string; starts_at: string; ends_at: string; duration_minutes: number; session_price_cents: number; currency: string;
  status: string; client: { full_name: string | null } | null;
};
export const listCoachBookings = async (coachId: string) =>
  unwrap<CoachBooking[]>(await supabase.from("bookings")
    .select("id, starts_at, ends_at, duration_minutes, session_price_cents, currency, status, client:users(full_name)")
    .eq("coach_id", coachId).order("starts_at", { ascending: false }).limit(50) as any);

// ----------------------------------------------------------------- créneaux proposés au client
export type WeeklySlot = { weekday: number; start_time: string; end_time: string };
const minutesOf = (time: string) => parseInt(time.slice(0, 2), 10) * 60 + parseInt(time.slice(3, 5), 10);

/** Heures de début possibles (toutes les 30 min) un jour donné, selon les disponibilités du coach. */
export function startTimesFor(day: Date, slots: WeeklySlot[], durationMinutes: number, notBefore: Date): Date[] {
  const out: Date[] = [];
  for (const s of slots.filter((x) => x.weekday === day.getDay())) {
    for (let m = minutesOf(s.start_time); m + durationMinutes <= minutesOf(s.end_time); m += 30) {
      const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(m / 60), m % 60);
      if (d > notBefore && !out.some((o) => o.getTime() === d.getTime())) out.push(d);
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}
