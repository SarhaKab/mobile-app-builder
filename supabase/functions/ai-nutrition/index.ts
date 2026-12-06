// KFIT AI — suggestions nutritionnelles générales sur une journée.
// Requiert : utilisateur connecté et majeur (déclaré), consentement « health_data », plafond non atteint.
// Ce n'est pas un avis médical ni diététique : l'application affiche l'avertissement correspondant.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  consumeQuota, CORS, fail, hasConsent, json, LANG_NAME, openAiKey, openAiModel, openAiRequest, SAFETY_RULES, serverClient, userContext,
} from "./ai.ts";

const DISCLAIMER_VERSION = "v1";
const GOALS = ["weight_loss", "muscle_gain", "strengthening", "cardio", "mobility", "fitness_recovery"];

type Input = { goal: string; sex: string; age: number; weight: number; height: number; activity: string; diet: string };

function validate(b: any): Input | null {
  const age = Number(b?.age), weight = Number(b?.weight), height = Number(b?.height);
  if (!GOALS.includes(b?.goal) || !["male", "female"].includes(b?.sex) || !["low", "moderate", "high"].includes(b?.activity)
    || !["omnivore", "vegetarian", "vegan"].includes(b?.diet)) return null;
  if (!(age >= 18 && age <= 99 && weight >= 30 && weight <= 300 && height >= 120 && height <= 230)) return null;
  return { goal: b.goal, sex: b.sex, age: Math.round(age), weight, height, activity: b.activity, diet: b.diet };
}

const int = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");

function clean(raw: any) {
  const meals = Array.isArray(raw?.meals) ? raw.meals.slice(0, 6).map((m: any) => ({
    name: str(m?.name, 60), time: str(m?.time, 20), calories: int(m?.calories),
    items: Array.isArray(m?.items) ? m.items.slice(0, 8).map((i: unknown) => str(i, 120)).filter(Boolean) : [],
  })) : [];
  const plan = {
    calories: int(raw?.calories), protein: int(raw?.protein), carbs: int(raw?.carbs), fats: int(raw?.fats),
    summary: str(raw?.summary, 400), meals,
    tips: Array.isArray(raw?.tips) ? raw.tips.slice(0, 5).map((t: unknown) => str(t, 200)).filter(Boolean) : [],
  };
  return plan.calories > 0 && meals.length ? plan : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "invalid_input");

  const ctx = await userContext(req);
  if (!ctx) return fail(401, "unauthorized");
  const { db, userId } = ctx;

  const input = validate(await req.json().catch(() => null));
  if (!input) return fail(400, "invalid_input");
  if (!(await hasConsent(db, userId, "health_data"))) return fail(403, "consent_required");
  if (!openAiKey()) return fail(503, "ai_not_configured");
  const quota = await consumeQuota(db, "nutrition");
  if (quota) return fail(quota === "ai_failed" ? 500 : 429, quota);

  const [{ data: me }, { data: health }] = await Promise.all([
    db.from("users").select("lang").eq("id", userId).maybeSingle(),
    db.from("client_health_data").select("allergies, dietary_preferences").eq("user_id", userId).maybeSingle(),
  ]);
  const lang = me?.lang ?? "fr";
  const allergies: string[] = health?.allergies ?? [];
  const prefs: string[] = health?.dietary_preferences ?? [];

  const system = [
    "You prepare general one-day meal ideas for users of KFIT, a fitness app.",
    SAFETY_RULES,
    "Keep daily energy within safe, moderate ranges: never below 1500 kcal for men or 1200 kcal for women, and no more than a moderate deficit or surplus.",
    `All text values must be in ${LANG_NAME[lang] ?? "French"}.`,
    "Reply ONLY with a JSON object.",
  ].join(" ");
  const prompt = `Profile: ${JSON.stringify(input)}. Allergies (must be strictly excluded): ${allergies.join(", ") || "none declared"}. ` +
    `Dietary preferences: ${[input.diet, ...prefs].join(", ")}. JSON schema: {"calories":int,"protein":int,"carbs":int,"fats":int,` +
    `"summary":string,"meals":[{"name":string,"time":string,"calories":int,"items":[string]}],"tips":[string]} with 4 meals, ` +
    `3 tips (hydration included), macros in grams.`;

  const res = await openAiRequest({
    temperature: 0.5, max_tokens: 1200, response_format: { type: "json_object" },
    messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
  });
  if (!res.ok) {
    console.error("openai error", res.status, await res.text().catch(() => ""));
    return fail(502, "ai_failed");
  }
  let plan;
  try {
    plan = clean(JSON.parse((await res.json())?.choices?.[0]?.message?.content ?? "{}"));
  } catch {
    plan = null;
  }
  if (!plan) return fail(502, "ai_failed");

  const { error } = await serverClient().from("nutrition_plans").insert({
    user_id: userId, input: { ...input, allergies }, plan, disclaimer_version: DISCLAIMER_VERSION, model: openAiModel(),
  });
  if (error) console.error("save plan failed", error.message);
  return json(200, { plan, input });
});
