// KFIT HOME — vidéos proposées par les coachs partenaires.
// Un coach validé envoie une vidéo depuis son téléphone ; elle reste invisible des clients jusqu'à la
// validation par l'équipe KFIT. Toutes les règles sont appliquées par la base (migration 0008).
import { Goal, L10n, Level } from "@/src/home";
import { Lang } from "@/src/i18n";
import { supabase } from "@/src/supabase";

// Version du texte de certification des droits affiché au coach. À changer si le texte change.
export const RIGHTS_VERSION = "2026-12-v1";
export const MAX_VIDEO_BYTES = 300 * 1024 * 1024;   // identique à la limite du stockage « videos »
export const MAX_VIDEO_SECONDS = 20 * 60;
export const VIDEO_EXTENSIONS = ["mp4", "mov", "m4v"];

export type ReviewStatus = "submitted" | "approved" | "rejected";
export type CoachVideo = {
  id: string; title: L10n; description: L10n; level: Level | null; goal: Goal | null; duration_seconds: number | null;
  storage_path: string; is_published: boolean; review_status: ReviewStatus; review_note: string | null;
  submitted_at: string | null; content_language: Lang | null; coach_id: string;
  coach?: { display_name: string } | null;
};
const COLS = "id,title,description,level,goal,duration_seconds,storage_path,is_published,review_status,review_note,submitted_at,content_language,coach_id";

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

export type PickedVideo = { uri: string; fileName?: string | null; mimeType?: string | null; fileSize?: number | null; duration?: number | null };
export type VideoMeta = { title: string; description: string; level: Level; goal: Goal; lang: Lang };

/** Erreurs traduites avec la clé `vidErr_<code>`. */
export class VideoError extends Error {
  code: "format" | "too_big" | "too_long" | "upload" | "save";
  constructor(code: VideoError["code"]) {
    super(code);
    this.code = code;
  }
}

export function checkVideo(v: PickedVideo) {
  const ext = (v.fileName ?? v.uri).split("?")[0].split(".").pop()?.toLowerCase() ?? "";
  const extOk = VIDEO_EXTENSIONS.includes(ext) || (v.mimeType ?? "").startsWith("video/");
  if (!extOk) throw new VideoError("format");
  if (v.fileSize != null && v.fileSize > MAX_VIDEO_BYTES) throw new VideoError("too_big");
  if (v.duration != null && v.duration / 1000 > MAX_VIDEO_SECONDS) throw new VideoError("too_long");
  return VIDEO_EXTENSIONS.includes(ext) ? ext : (v.mimeType ?? "").includes("quicktime") ? "mov" : "mp4";
}

/** Envoie le fichier dans l'espace privé du coach puis enregistre la vidéo « en attente de validation ». */
export async function submitVideo(coachId: string, file: PickedVideo, meta: VideoMeta) {
  const ext = checkVideo(file);
  const path = `coach-submissions/${coachId}/${Date.now()}.${ext}`;
  const contentType = ext === "mov" ? "video/quicktime" : "video/mp4";

  const signed = await supabase.storage.from("videos").createSignedUploadUrl(path);
  if (signed.error) throw new VideoError("upload");
  try {
    // Le fichier est lu par le système (Blob natif), sans être chargé en entier dans la mémoire de l'app.
    const blob = await (await fetch(file.uri)).blob();
    const up = await supabase.storage.from("videos").uploadToSignedUrl(path, signed.data.token, blob, { contentType });
    if (up.error) throw up.error;
  } catch {
    throw new VideoError("upload");
  }
  const { error } = await supabase.from("videos").insert({
    coach_id: coachId, storage_path: path, title: { [meta.lang]: meta.title }, description: meta.description ? { [meta.lang]: meta.description } : {},
    level: meta.level, goal: meta.goal, duration_seconds: file.duration ? Math.max(1, Math.round(file.duration / 1000)) : null,
    content_language: meta.lang, rights_version: RIGHTS_VERSION,
  });
  if (error) {
    await supabase.storage.from("videos").remove([path]);   // pas de fichier orphelin
    throw new VideoError("save");
  }
}

export const listMyVideos = async (coachId: string) =>
  unwrap<CoachVideo[]>(await supabase.from("videos").select(COLS).eq("coach_id", coachId).order("created_at", { ascending: false }) as any);

/** Correction d'une vidéo refusée ou en attente : elle repart en validation. */
export const updateMyVideo = async (v: CoachVideo, meta: VideoMeta) =>
  unwrap(await supabase.from("videos").update({
    title: { ...v.title, [meta.lang]: meta.title }, description: { ...v.description, [meta.lang]: meta.description },
    level: meta.level, goal: meta.goal,
  }).eq("id", v.id).select("id").single());

/** Retrait d'une vidéo non publiée (fichier compris). */
export async function deleteMyVideo(v: CoachVideo) {
  unwrap(await supabase.from("videos").delete().eq("id", v.id).select("id"));
  await supabase.storage.from("videos").remove([v.storage_path]);
}

// ----------------------------------------------------------------- équipe KFIT
export const listVideosToReview = async (status: ReviewStatus) =>
  unwrap<CoachVideo[]>(await supabase.from("videos").select(`${COLS},coach:coach_profiles(display_name)`)
    .eq("review_status", status).order("submitted_at") as any);

export const reviewVideo = async (id: string, approve: boolean, note: string | null) =>
  unwrap(await supabase.rpc("review_video", { p_video: id, p_approve: approve, p_note: note }));
