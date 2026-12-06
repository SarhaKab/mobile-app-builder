// KFIT AI — appels aux fonctions Supabase « ai-coach » et « ai-nutrition ».
// Remplace l'ancien serveur hébergé par Emergent. La clé Anthropic (Claude) reste côté serveur (secret Supabase ANTHROPIC_API_KEY).
import { fetch as expoFetch } from "expo/fetch";
import { Platform } from "react-native";

import { supabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/src/supabase";

export const AI_ERRORS = ["ai_not_configured", "ai_quota_minute", "ai_quota_day", "consent_required",
  "invalid_input", "ai_failed", "unauthorized"] as const;
export type AiErrorCode = (typeof AI_ERRORS)[number];

/** Erreur dont le code se traduit avec la clé `aiErr_<code>`. */
export class AiError extends Error {
  code: AiErrorCode;
  constructor(code: AiErrorCode) {
    super(code);
    this.code = code;
  }
}
export const aiErrorKey = (e: unknown) => `aiErr_${e instanceof AiError ? e.code : "ai_failed"}`;

const fnUrl = (name: string) => `${SUPABASE_URL}/functions/v1/${name}`;

async function headers() {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new AiError("unauthorized");
  return { Authorization: `Bearer ${token}`, apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" };
}

async function toError(res: Response | { json: () => Promise<any>; status: number }) {
  const code = (await res.json().catch(() => ({})))?.error;
  if (AI_ERRORS.includes(code)) return new AiError(code);
  return new AiError(res.status === 401 ? "unauthorized" : "ai_failed");
}

/** Assistant KFIT : la réponse arrive morceau par morceau (onDelta). */
export async function aiChat(message: string, onDelta: (text: string) => void) {
  const f: typeof expoFetch = Platform.OS === "web" ? (globalThis.fetch as any) : expoFetch;
  let res;
  try {
    res = await f(fnUrl("ai-coach"), { method: "POST", headers: await headers(), body: JSON.stringify({ message }) });
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError("ai_failed");
  }
  if (!res.ok) throw await toError(res);
  if (!res.body) throw new AiError("ai_failed");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split("\n\n");
    buf = parts.pop() ?? "";
    for (const part of parts) {
      const line = part.replace(/^data: /, "").trim();
      if (!line || line === "[DONE]") continue;
      const ev = JSON.parse(line);
      if (ev.error) throw new AiError(AI_ERRORS.includes(ev.error) ? ev.error : "ai_failed");
      if (ev.delta) onDelta(ev.delta);
    }
  }
}

export type CoachMessage = { id: string; role: "user" | "assistant"; content: string };
export async function loadCoachMessages(userId: string) {
  const { data, error } = await supabase.from("ai_messages").select("id, role, content")
    .eq("user_id", userId).order("created_at", { ascending: true }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as CoachMessage[];
}
export async function clearCoachMessages(userId: string) {
  const { error } = await supabase.from("ai_messages").delete().eq("user_id", userId);
  if (error) throw new Error(error.message);
}

// ----------------------------------------------------------------- nutrition
export type NutritionInput = { goal: string; sex: string; age: number; weight: number; height: number; activity: string; diet: string };
export type Meal = { name: string; time: string; calories: number; items: string[] };
export type NutritionPlan = { calories: number; protein: number; carbs: number; fats: number; summary: string; meals: Meal[]; tips: string[] };

export async function aiNutrition(input: NutritionInput): Promise<NutritionPlan> {
  let res;
  try {
    res = await fetch(fnUrl("ai-nutrition"), { method: "POST", headers: await headers(), body: JSON.stringify(input) });
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError("ai_failed");
  }
  if (!res.ok) throw await toError(res);
  return (await res.json()).plan as NutritionPlan;
}

export async function latestNutritionPlan(userId: string) {
  const { data, error } = await supabase.from("nutrition_plans").select("plan, input")
    .eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data as { plan: NutritionPlan; input: Partial<NutritionInput> & { allergies?: string[] } } | null;
}
