import { useSegments } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

// Compteur de visites sans cookie, sur la version web seulement (rien sur iPhone et Android).
// Envoie le nom de l'écran (jamais un identifiant), le type d'appareil et, à l'arrivée, le nom de domaine du site
// d'où vient la personne. Respecte « Ne pas me suivre » du navigateur. Espace administrateur non compté.
let arrival = true;

export function useVisits() {
  const segments = useSegments() as string[];
  const screen = "/" + segments.filter((x) => !x.startsWith("(")).join("/");
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined" || screen.startsWith("/admin")) return;
    const n = navigator as any;
    if (window.location.hostname === "localhost" || n.globalPrivacyControl || n.doNotTrack === "1" || n.webdriver) return;
    let r = "interne";
    if (arrival) {
      const nav = performance.getEntriesByType("navigation")[0] as any;
      if (!nav || nav.type === "navigate") {
        try { r = document.referrer ? new URL(document.referrer).hostname : ""; } catch { r = ""; }
      }
      arrival = false;
    }
    fetch("https://judrezukopidnhibodek.supabase.co/functions/v1/visite", {
      method: "POST",
      keepalive: true,
      credentials: "omit",
      body: JSON.stringify({ p: screen, r, s: new URLSearchParams(window.location.search).get("utm_source"), a: window.innerWidth < 768 ? "telephone" : "ordinateur" }),
    }).catch(() => {});
  }, [screen]);
}
