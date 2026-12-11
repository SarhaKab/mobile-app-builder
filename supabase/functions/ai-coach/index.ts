// KFIT AI — assistant de coaching (réponse en continu).
// Requiert : utilisateur connecté, consentement « ai_assistant », plafond d'utilisation non atteint.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  aiKey, aiRequest, ChatMessage, consumeQuota, CORS, fail, hasConsent, LANG_NAME, SAFETY_RULES, serverClient, userContext,
} from "./ai.ts";

const HISTORY = 12;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "invalid_input");

  const ctx = await userContext(req);
  if (!ctx) return fail(401, "unauthorized");
  const { db, userId } = ctx;

  const body = await req.json().catch(() => ({}));
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 2000) return fail(400, "invalid_input");

  if (!(await hasConsent(db, userId, "ai_assistant"))) return fail(403, "consent_required");
  if (!aiKey()) return fail(503, "ai_not_configured");
  const quota = await consumeQuota(db, "coach");
  if (quota) return fail(quota === "ai_failed" ? 500 : 429, quota);

  // Contexte lu avec les droits de l'utilisateur : uniquement ses propres données.
  const [{ data: me }, { data: profile }, { data: enrollment }, { data: history }] = await Promise.all([
    db.from("users").select("full_name, lang").eq("id", userId).maybeSingle(),
    db.from("client_profiles").select("goals, level").eq("user_id", userId).maybeSingle(),
    db.from("program_enrollments").select("program:programs(title)").eq("user_id", userId)
      .order("started_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("ai_messages").select("role, content").eq("user_id", userId)
      .order("created_at", { ascending: false }).limit(HISTORY),
  ]);
  // Allergies et préférences alimentaires : seulement si l'utilisateur a consenti au traitement de ses données de santé.
  const health = (await hasConsent(db, userId, "health_data"))
    ? (await db.from("client_health_data").select("allergies, dietary_preferences").eq("user_id", userId).maybeSingle()).data
    : null;

  const lang = me?.lang ?? "fr";
  const programTitle = (enrollment as any)?.program?.title?.[lang] ?? (enrollment as any)?.program?.title?.en ?? "none";
  const system = [
    "You are the KFIT AI assistant (KFIT by FlexBridge, a premium fitness and coaching app). Motto: Train smarter. Live stronger.",
    SAFETY_RULES,
    "Be concise, warm, motivating and practical. Use short paragraphs or short bullet lists.",
    `Always reply in ${LANG_NAME[lang] ?? "French"}.`,
    `User first name: ${(me?.full_name ?? "").split(" ")[0] || "unknown"}. Goals: ${(profile?.goals ?? []).join(", ") || "unknown"}.`,
    `Level: ${profile?.level ?? "unknown"}. Current KFIT program: ${programTitle}.`,
    health ? `Allergies: ${(health.allergies ?? []).join(", ") || "none declared"}. Dietary preferences: ${(health.dietary_preferences ?? []).join(", ") || "none declared"}.` : "",
  ].filter(Boolean).join("\n");

  // L'API exige une alternance utilisateur / assistant commençant par l'utilisateur : on fusionne les messages consécutifs.
  const past: ChatMessage[] = [];
  for (const m of (history ?? []).reverse()) {
    const last = past[past.length - 1];
    if (last && last.role === m.role) last.content += `\n\n${m.content}`;
    else if (past.length || m.role === "user") past.push({ role: m.role, content: m.content });
  }
  if (past.length && past[past.length - 1].role === "user") past.pop(); // question restée sans réponse
  const server = serverClient();
  await server.from("ai_messages").insert({ user_id: userId, role: "user", content: message });

  const upstream = await aiRequest({ stream: true, max_tokens: 2000, system, messages: [...past, { role: "user", content: message }] });
  if (!upstream.ok || !upstream.body) {
    console.error("anthropic error", upstream.status, await upstream.text().catch(() => ""));
    return fail(502, "ai_failed");
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      const reader = upstream.body!.getReader();
      const decoder = new TextDecoder();
      let buf = "", full = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            const data = line.replace(/^data: ?/, "").trim();
            if (!data || data === "[DONE]" || !line.startsWith("data:")) continue;
            const ev = JSON.parse(data);
            if (ev?.type === "error") throw new Error(ev?.error?.message ?? "upstream error");
            // Seul le texte est relayé (les éventuels blocs de réflexion du modèle sont ignorés).
            const delta = ev?.type === "content_block_delta" && ev?.delta?.type === "text_delta" ? ev.delta.text : "";
            if (delta) { full += delta; send({ delta }); }
          }
        }
      } catch (e) {
        console.error("stream error", e);
        send({ error: "ai_failed" });
      }
      if (full) await server.from("ai_messages").insert({ user_id: userId, role: "assistant", content: full.slice(0, 8000) });
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });
  return new Response(stream, { headers: { ...CORS, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
});
