// Pays / marché KFIT de l'utilisateur.
//
// Avant la connexion, le marché est deviné à partir du fuseau horaire et de la région de l'appareil
// (aucune géolocalisation, aucune donnée envoyée) ; l'utilisateur peut le changer. Il est transmis
// à l'inscription puis enregistré dans users.market_code (modifiable dans le profil).
// La France est le marché prioritaire : c'est le choix par défaut.
import { useCallback, useEffect, useState } from "react";

import { storage } from "@/src/utils/storage";

export const MARKETS = ["fr", "mx-tulum"] as const;
export type MarketCode = (typeof MARKETS)[number];
export const DEFAULT_MARKET: MarketCode = "fr";

const KEY = "kfit_market";

export const isMarket = (v: unknown): v is MarketCode => MARKETS.includes(v as MarketCode);

/** Visuel d'accueil propre à chaque marché. */
export const MARKET_IMAGE: Record<MarketCode, string> = {
  fr: "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=1200",
  "mx-tulum": "https://images.unsplash.com/photo-1504730655501-24c39ac53f0e?w=1200",
};

export function detectMarket(): MarketCode {
  try {
    const opts = Intl.DateTimeFormat().resolvedOptions();
    const tz = opts.timeZone ?? "";
    const region = (opts.locale ?? "").split("-")[1]?.toUpperCase();
    if (tz === "America/Cancun" || tz === "America/Merida" || region === "MX") return "mx-tulum";
  } catch {
    // Intl indisponible : marché par défaut
  }
  return DEFAULT_MARKET;
}

/** Marché choisi sur l'appareil avant la connexion (sinon celui détecté). */
export function useDeviceMarket() {
  const [market, setMarketState] = useState<MarketCode>(detectMarket);
  useEffect(() => {
    storage.getItem(KEY, "").then((m) => { if (isMarket(m)) setMarketState(m); });
  }, []);
  const setMarket = useCallback((m: MarketCode) => {
    setMarketState(m);
    storage.setItem(KEY, m);
  }, []);
  return { market, setMarket };
}

export const storedMarket = async (): Promise<MarketCode> => {
  const m = await storage.getItem(KEY, "");
  return isMarket(m) ? m : detectMarket();
};
