// KFIT — vérification d'identité (Stripe Identity, compte plateforme FlexBridge).
//
// Actions (POST { action }) :
//  - status : où en est la vérification de l'utilisateur connecté ;
//  - start  : ouvre (ou reprend) une vérification Stripe : pièce d'identité officielle + selfie en direct
//             comparé au visage de la pièce. Renvoie l'adresse de la page sécurisée de Stripe.
// Le résultat n'est jamais décidé ici : seul le webhook Stripe signé (stripe-webhook) marque l'identité
// comme vérifiée et dépose le selfie vérifié comme photo de profil.
import { appUrl, CORS, fail, json, PayFailure, serverClient, stripe, userContext } from "./stripe.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "invalid_input");
  const ctx = await userContext(req);
  if (!ctx) return fail(401, "unauthorized");
  const body = await req.json().catch(() => ({}));
  const server = serverClient();

  try {
    switch (body?.action) {
      case "status": return json(200, await status(ctx.userId));
      case "start": return json(200, await start(ctx.userId, body?.consent === true));
      default: return fail(400, "invalid_input");
    }
  } catch (e) {
    if (e instanceof PayFailure) return fail(e.status, e.code);
    console.error("identity error", e);
    return fail(500, "stripe_failed");
  }

  async function status(userId: string) {
    const [{ data: row }, { data: user }] = await Promise.all([
      server.from("identity_verifications").select("status, last_error, verified_at").eq("user_id", userId).maybeSingle(),
      server.from("users").select("identity_verified_at, avatar_path").eq("id", userId).single(),
    ]);
    if (user?.identity_verified_at && user?.avatar_path) return { state: "verified", verified_at: user.identity_verified_at };
    if (!row) return { state: "none" };
    // Vérification acceptée par Stripe mais photo pas encore enregistrée : le webhook est en cours.
    return { state: row.status === "verified" ? "processing" : row.status, error: row.last_error ?? null };
  }

  async function start(userId: string, consent: boolean) {
    if (!consent) throw new PayFailure("invalid_input"); // accord explicite (traitement biométrique, RGPD art. 9)
    const current = await status(userId);
    if (current.state === "verified" || current.state === "processing") return current;

    // Une vérification encore ouverte est reprise (pas de seconde facturation Stripe).
    const { data: row } = await server.from("identity_verifications").select("session_id").eq("user_id", userId).maybeSingle();
    if (row) {
      const session = await stripe("GET", `identity/verification_sessions/${row.session_id}`);
      if (session.status === "requires_input" && session.url) return { state: "requires_input", url: session.url };
      if (session.status === "processing") return { state: "processing" };
    }

    const session = await stripe("POST", "identity/verification_sessions", {
      type: "document",
      client_reference_id: userId,
      metadata: { kfit_user_id: userId },
      options: {
        document: {
          allowed_types: ["driving_license", "id_card", "passport"],
          require_live_capture: true,
          require_matching_selfie: true,
        },
      },
      return_url: `${appUrl()}/verification?done=1`,
    });
    const { error } = await server.from("identity_verifications").upsert({
      user_id: userId, session_id: session.id, status: "requires_input", last_error: null,
      livemode: !!session.livemode, consented_at: new Date().toISOString(), verified_at: null,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return { state: "requires_input", url: session.url };
  }
});
