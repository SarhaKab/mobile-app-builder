// Outils communs aux fonctions IA de KFIT (copie identique dans ai-coach/ et ai-nutrition/).
// Prestataire d'IA : Anthropic (Claude). La clé vit uniquement dans les secrets Supabase (ANTHROPIC_API_KEY),
// jamais dans l'application. Modèle réglable avec le secret ANTHROPIC_MODEL.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Codes d'erreur traduits côté application (clés aiErr_*).
export type AiError = "ai_not_configured" | "ai_quota_minute" | "ai_quota_day" | "consent_required" | "invalid_input" | "ai_failed" | "unauthorized";
export const fail = (status: number, code: AiError) => json(status, { error: code });

export const LANG_NAME: Record<string, string> = { en: "English", es: "Spanish", fr: "French" };

/** Client agissant avec les droits de l'utilisateur connecté (les règles RLS s'appliquent). */
export async function userContext(req: Request): Promise<{ db: SupabaseClient; userId: string } | null> {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data, error } = await db.auth.getUser(auth.slice(7));
  if (error || !data.user) return null;
  return { db, userId: data.user.id };
}

/** Client serveur : réservé aux écritures que l'utilisateur ne peut pas faire lui-même (réponses de l'IA). */
export const serverClient = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

export async function hasConsent(db: SupabaseClient, userId: string, purpose: string) {
  const { data } = await db.rpc("has_consent", { p_user: userId, p_purpose: purpose });
  return data === true;
}

/** Compte l'appel ; renvoie un code d'erreur si le plafond est atteint. */
export async function consumeQuota(db: SupabaseClient, kind: "coach" | "nutrition"): Promise<AiError | null> {
  const { error } = await db.rpc("consume_ai_quota", { p_kind: kind });
  if (!error) return null;
  if (error.message.includes("ai_quota_minute")) return "ai_quota_minute";
  if (error.message.includes("ai_quota_day")) return "ai_quota_day";
  console.error("quota error", error.message);
  return "ai_failed";
}

export const aiKey = () => Deno.env.get("ANTHROPIC_API_KEY") ?? "";
export const aiModel = () => Deno.env.get("ANTHROPIC_MODEL") || "claude-haiku-5-5";

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** Appel à l'API Messages d'Anthropic. Pas de « temperature » : certains modèles récents la refusent. */
export function aiRequest(body: { system: string; messages: ChatMessage[]; max_tokens: number; stream?: boolean }) {
  return fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": aiKey(), "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: aiModel(), ...body }),
  });
}

/** Texte d'une réponse complète (blocs « text » uniquement). */
export const responseText = (data: any): string =>
  (data?.content ?? []).filter((b: any) => b?.type === "text").map((b: any) => b.text).join("");

// Règles communes à toutes les réponses de l'IA (cahier des charges, section 3.C).
export const SAFETY_RULES = [
  "You are an AI assistant, not a doctor, dietitian, nutritionist or health professional, and you must never present yourself as one.",
  "Never diagnose, never prescribe or adjust a treatment or medication, and never replace medical follow-up.",
  "Give general, educational fitness and nutrition guidance only.",
  "If the user mentions pain, injury, illness, a medical condition, medication, pregnancy, an eating disorder, extreme weight loss, or anything worrying, stop and recommend seeing a qualified professional (doctor, physiotherapist, registered dietitian).",
  "Never recommend extreme calorie restriction, fasting protocols, supplements beyond basic food-first advice, or anything unsafe.",
  "Strictly respect the user's allergies and dietary preferences.",
].join(" ");
