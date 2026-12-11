// KFIT — inscription à la liste d'attente (kfit.fr et kfitai.com).
// Appelée par les formulaires des sites (sans connexion). Enregistre l'inscription dans site_leads,
// envoie un e-mail de confirmation à la personne (français ou anglais) et une alerte à l'équipe KFIT.
// Secrets : RESEND_API_KEY et l'expéditeur KFIT_EMAIL_FROM (ou EMAIL_FROM), sur un domaine validé dans Resend.
// Sans clé Resend, l'inscription est enregistrée et la réponse indique que l'e-mail n'est pas parti.
import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const RESEND = Deno.env.get("RESEND_API_KEY");
const FROM = Deno.env.get("KFIT_EMAIL_FROM") ?? Deno.env.get("EMAIL_FROM") ?? Deno.env.get("RESEND_FROM");
const TEAM = Deno.env.get("KFIT_TEAM_EMAIL") ?? "supportkfit@gmail.com";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "") || null;

async function send(to: string[], subject: string, html: string, replyTo?: string) {
  if (!RESEND || !FROM) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to, subject, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!r.ok) console.error("Resend", r.status, await r.text());
  return r.ok;
}

const frame = (body: string, foot: string) => `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#131913;font-size:15px;line-height:1.6">
  <p style="font-size:26px;font-weight:800;font-style:italic;letter-spacing:.02em;margin:0 0 18px">KFIT</p>${body}
  <p style="font-size:13px;color:#5A665C;margin-top:28px">${foot}</p></div>`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    if (b.website) return json({ status: "ok" }); // piège à robots
    const site = b.site === "kfit-fr" || b.site === "kfit-ca" ? b.site : null;
    const role = ["client", "coach", "gym"].includes(b.role) ? b.role : null;
    const email = txt(b.email, 254)?.toLowerCase() ?? null;
    const city = txt(b.city, 120);
    const lang = b.lang === "en" ? "en" : "fr";
    if (!site || !role || !city || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "invalid" }, 400);
    if (b.consent !== true) return json({ error: "consent" }, 400);
    const name = txt(b.name, 120);

    const { data: row, error } = await admin.from("site_leads")
      .insert({ site, role, name, email, city, lang, consent: true }).select("id").single();
    if (error) {
      if (error.code === "23505") return json({ status: "duplicate" });
      console.error(error);
      return json({ error: "save" }, 500);
    }

    const canada = site === "kfit-ca";
    const hello = lang === "en" ? (name ? `Hi ${esc(name)},` : "Hi,") : (name ? `Bonjour ${esc(name)},` : "Bonjour,");
    const roleFr = { client: "en tant que client·e", coach: "en tant que coach", gym: "pour ta salle de sport" }[role as "client"];
    const roleEn = { client: "as a client", coach: "as a coach", gym: "for your gym" }[role as "client"];
    const body = lang === "en"
      ? `<p>${hello}</p><p>You're on the KFIT waitlist ${roleEn}${canada ? " for Canada" : ""}. We'll send you one email when KFIT launches${canada ? ` in ${esc(city)}` : ""}.</p><p>See you soon,<br>The KFIT team</p>`
      : `<p>${hello}</p><p>Ton inscription sur la liste d'attente de KFIT ${roleFr}${canada ? " au Canada" : ""} est bien enregistrée. On t'enverra un seul e-mail à la sortie${canada ? ` à ${esc(city)}` : " de l'application"}.</p><p>À très vite,<br>L'équipe KFIT</p>`;
    const foot = lang === "en"
      ? `KFIT, an app by FlexBridge · <a href="https://${canada ? "kfitai.com" : "kfit.fr"}" style="color:#5E7563">${canada ? "kfitai.com" : "kfit.fr"}</a><br>Reply to this email at any time to have your information deleted.`
      : `KFIT, une application FlexBridge · <a href="https://${canada ? "kfitai.com" : "kfit.fr"}" style="color:#5E7563">${canada ? "kfitai.com" : "kfit.fr"}</a><br>Tu peux demander la suppression de tes informations à tout moment en répondant à cet e-mail.`;
    const sent = await send([email], lang === "en" ? "KFIT: you're on the waitlist" : "KFIT : ton inscription sur la liste d'attente est confirmée", frame(body, foot), TEAM);

    const alert = frame(`<p><strong>Nouvelle inscription sur la liste d'attente (${canada ? "kfitai.com, Canada" : "kfit.fr, France"})</strong></p>
      <p>Profil : ${{ client: "Client", coach: "Coach", gym: "Salle de sport" }[role as "client"]}<br>Nom : ${esc(name ?? "—")}<br>Ville : ${esc(city)}<br>E-mail : ${esc(email)}<br>Langue : ${lang}</p>`, "Alerte automatique de la liste d'attente KFIT.");
    await send([TEAM], `Liste d'attente KFIT ${canada ? "Canada" : "France"} : ${role} à ${city}`, alert, email);

    if (sent) await admin.from("site_leads").update({ confirmation_sent_at: new Date().toISOString() }).eq("id", row.id);
    return json({ status: "ok", email_sent: sent });
  } catch (e) {
    console.error(e);
    return json({ error: "unexpected" }, 500);
  }
});
