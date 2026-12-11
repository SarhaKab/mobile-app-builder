// Notifications KFIT (table notifications : décisions de l'équipe, réservations, missions).
// Chaque utilisateur ne lit et ne marque que les siennes (RLS).
import { supabase } from "@/src/supabase";

export type Notification = { id: string; kind: string; payload: Record<string, any>; read_at: string | null; created_at: string };

export async function unreadCount(userId: string) {
  const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true })
    .eq("user_id", userId).is("read_at", null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function listNotifications(userId: string) {
  const { data, error } = await supabase.from("notifications").select("id,kind,payload,read_at,created_at")
    .eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as Notification[];
}

export async function markAllRead(userId: string) {
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() })
    .eq("user_id", userId).is("read_at", null);
  if (error) throw new Error(error.message);
}

/** Lien vers l'écran concerné par une notification. */
export function notificationTarget(n: Notification): string | null {
  if (n.kind === "coach_status") return "/pro";
  if (n.kind === "video_review") return "/pro/videos";
  if (n.kind === "mission_offer") return "/pro/missions";
  if (["booking_confirmed", "booking_cancelled", "payment_confirmed", "payment_received"].includes(n.kind)) return "/booking";
  return null;
}
