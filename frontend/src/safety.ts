// Sécurité des utilisateurs (exigences des stores) : signaler un coach ou une vidéo, bloquer un coach,
// supprimer son compte, et traitement des signalements par l'équipe KFIT.
import { supabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/src/supabase";

export const REPORT_REASONS = ["inappropriate", "dangerous", "harassment", "fraud", "copyright", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportTarget = "coach" | "video";

const unwrap = <T>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

export const reportContent = async (reporterId: string, target: ReportTarget, targetId: string, reason: ReportReason, details: string) =>
  unwrap(await supabase.from("content_reports").insert({
    reporter_id: reporterId, target_type: target, target_id: targetId, reason, details: details.trim().slice(0, 2000) || null,
  }));

// ---------------------------------------------------------------- blocages
export const blockUser = async (userId: string, blockedId: string) =>
  unwrap(await supabase.from("user_blocks").upsert({ user_id: userId, blocked_id: blockedId }, { onConflict: "user_id,blocked_id", ignoreDuplicates: true }));

export const unblockUser = async (userId: string, blockedId: string) =>
  unwrap(await supabase.from("user_blocks").delete().eq("user_id", userId).eq("blocked_id", blockedId));

export async function listBlocked(userId: string) {
  const rows = unwrap(await supabase.from("user_blocks").select("blocked_id, created_at").eq("user_id", userId)
    .order("created_at", { ascending: false })) as { blocked_id: string; created_at: string }[];
  if (rows.length === 0) return [];
  const coaches = unwrap(await supabase.from("coach_profiles").select("user_id, display_name")
    .in("user_id", rows.map((r) => r.blocked_id))) as { user_id: string; display_name: string }[];
  const names = Object.fromEntries(coaches.map((c) => [c.user_id, c.display_name]));
  return rows.map((r) => ({ id: r.blocked_id, name: names[r.blocked_id] || "—", since: r.created_at }));
}

// ---------------------------------------------------------------- suppression du compte
export type DeleteErrorCode = "active_booking" | "staff_account" | "account_not_found" | "failed";

export async function deleteMyAccount(): Promise<void> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error("failed");
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "DELETE" }),
    });
  } catch {
    throw new Error("failed");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(["active_booking", "staff_account", "account_not_found"].includes(data?.error) ? data.error : "failed");
  }
}

// ---------------------------------------------------------------- équipe KFIT
export type ContentReport = {
  id: string; target_type: ReportTarget; target_id: string; reason: ReportReason; details: string | null;
  status: "open" | "in_review" | "resolved" | "rejected"; resolution: string | null; created_at: string;
  target_name?: string;
};

export async function listReports(open: boolean) {
  const q = supabase.from("content_reports").select("id, target_type, target_id, reason, details, status, resolution, created_at")
    .order("created_at", { ascending: !open }).limit(100);
  const rows = unwrap(await (open ? q.in("status", ["open", "in_review"]) : q.in("status", ["resolved", "rejected"]))) as ContentReport[];
  // Nom lisible de ce qui est signalé (coach ou titre de la vidéo).
  const coachIds = rows.filter((r) => r.target_type === "coach").map((r) => r.target_id);
  const videoIds = rows.filter((r) => r.target_type === "video").map((r) => r.target_id);
  const [coaches, videos] = await Promise.all([
    coachIds.length ? supabase.from("coach_profiles").select("user_id, display_name").in("user_id", coachIds) : Promise.resolve({ data: [] }),
    videoIds.length ? supabase.from("videos").select("id, title").in("id", videoIds) : Promise.resolve({ data: [] }),
  ]);
  const names: Record<string, string> = {};
  for (const c of (coaches.data ?? []) as any[]) names[c.user_id] = c.display_name;
  for (const v of (videos.data ?? []) as any[]) names[v.id] = v.title?.fr ?? v.title?.en ?? Object.values(v.title ?? {})[0] ?? "";
  return rows.map((r) => ({ ...r, target_name: names[r.target_id] }));
}

export const resolveReport = async (id: string, status: "in_review" | "resolved" | "rejected", resolution: string) =>
  unwrap(await supabase.rpc("resolve_content_report", { p_report: id, p_status: status, p_resolution: resolution }));
