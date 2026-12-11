// Vérification d'identité (Stripe Identity) et photos de profil vérifiées.
// La photo de profil est le selfie pris en direct pendant la vérification, que Stripe a comparé à la pièce
// d'identité : elle ne peut pas être choisie ni remplacée depuis l'application.
import { supabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/src/supabase";

export type IdentityState = "none" | "requires_input" | "processing" | "verified" | "canceled";
export type IdentityStatus = { state: IdentityState; error?: string | null; url?: string };

export const ID_ERRORS = ["identity_not_configured", "live_mode_blocked", "payments_not_configured", "unauthorized", "invalid_input", "stripe_failed"] as const;
export class IdentityError extends Error {
  constructor(public code: string) { super(code); }
}
export const identityErrorKey = (e: unknown) => {
  const code = e instanceof IdentityError ? e.code : "stripe_failed";
  return code === "unauthorized" ? "idErr_unauthorized" : code === "invalid_input" ? "idErr_consent" : "idErr_failed";
};

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new IdentityError("unauthorized");
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/identity`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new IdentityError("stripe_failed");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new IdentityError(typeof data?.error === "string" ? data.error : "stripe_failed");
  return data as T;
}

export const identityStatus = () => call<IdentityStatus>({ action: "status" });
/** Ouvre ou reprend la vérification ; l'accord explicite de l'utilisateur est obligatoire. */
export const startIdentity = () => call<IdentityStatus>({ action: "start", consent: true });

// ------------------------------------------------------------------ photos (stockage privé, liens temporaires)
const cache = new Map<string, { url: string; until: number }>();
const TTL_S = 3600;

/** Lien temporaire vers une photo de profil (null si la photo n'est pas visible pour l'utilisateur). */
export async function photoUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const hit = cache.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from("profile-photos").createSignedUrl(path, TTL_S);
  if (error || !data?.signedUrl) return null;
  cache.set(path, { url: data.signedUrl, until: Date.now() + (TTL_S - 300) * 1000 });
  return data.signedUrl;
}

/** Liens des photos de plusieurs personnes (coachs validés, ou personnes avec qui l'on partage une séance). */
export async function photoUrls(paths: Record<string, string | null | undefined>): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(Object.entries(paths).map(async ([id, p]) => {
    const url = await photoUrl(p);
    if (url) out[id] = url;
  }));
  return out;
}

/** Chemins des photos de profil visibles, par identifiant d'utilisateur. */
export async function profilePhotoPaths(userIds: string[]): Promise<Record<string, string>> {
  if (userIds.length === 0) return {};
  const { data, error } = await supabase.rpc("profile_photos", { p_users: userIds });
  if (error) return {};
  return Object.fromEntries((data ?? []).map((r: { user_id: string; avatar_path: string }) => [r.user_id, r.avatar_path]));
}
