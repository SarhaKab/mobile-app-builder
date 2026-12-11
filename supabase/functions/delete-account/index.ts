// KFIT — suppression du compte par l'utilisateur connecté (Google Play, App Store 5.1.1(v), RGPD).
// 1. Vérifie l'utilisateur (jeton de connexion) et la confirmation « DELETE ».
// 2. anonymize_account() : refuse s'il reste une séance à venir ou en cours, sinon efface les données
//    personnelles (séances et paiements conservés sans lien avec la personne, obligations comptables).
// 3. Efface les justificatifs du coach et la photo de profil du stockage privé.
// 4. Remplace l'e-mail de connexion et bloque définitivement l'accès.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Codes traduits côté application (clés delErr_*).
const KNOWN = ["active_booking", "staff_account", "account_not_found"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "invalid_input" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json(401, { error: "unauthorized" });
  const { data: { user } } = await admin.auth.getUser(auth.slice(7));
  if (!user) return json(401, { error: "unauthorized" });

  const body = await req.json().catch(() => ({}));
  if (body?.confirmation !== "DELETE") return json(400, { error: "invalid_input" });

  const { data, error } = await admin.rpc("anonymize_account", { p_user: user.id });
  if (error) {
    const code = KNOWN.find((k) => error.message.includes(k)) ?? "failed";
    if (code === "failed") console.error("anonymize_account failed", user.id, error.message);
    return json(code === "failed" ? 500 : 409, { error: code });
  }

  // Justificatifs (pièce d'identité, diplômes, assurance…) : effacés du stockage privé.
  const files: string[] = data?.document_files ?? [];
  for (let i = 0; i < files.length; i += 100) {
    const { error: e } = await admin.storage.from("coach-documents").remove(files.slice(i, i + 100));
    if (e) console.error("document removal failed", user.id, e.message);
  }

  // Photo de profil (selfie vérifié) : effacée du stockage privé.
  const { data: photos } = await admin.storage.from("profile-photos").list(user.id, { limit: 100 });
  if (photos?.length) {
    const { error: e } = await admin.storage.from("profile-photos").remove(photos.map((f) => `${user.id}/${f.name}`));
    if (e) console.error("profile photo removal failed", user.id, e.message);
  }

  const { error: authErr } = await admin.auth.admin.updateUserById(user.id, {
    email: `deleted-${user.id}@kfit.invalid`,
    email_confirm: true,
    user_metadata: {},
    ban_duration: "876000h",
  });
  if (authErr) console.error("login lock failed", user.id, authErr.message);

  return json(200, { ok: true });
});
