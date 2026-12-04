"use client";

import { useEffect } from "react";
import { polyfillCountryFlagEmojis } from "country-flag-emoji-polyfill";
// Chargé sur toutes les pages : capte la proposition d'installation avant l'affichage du bouton (accueil).
import "@/client/install";

// Windows (Chrome, Edge…) n'a pas d'emoji drapeau (« FR » à la place) : police de drapeaux servie par le site, chargée
// seulement si le navigateur en a besoin et utilisée seulement pour ces caractères (unicode-range).
const FLAG_FONT = "Twemoji Country Flags";

// Production seulement : en dev, le cache gênerait le rechargement à chaud.
export function ServiceWorkerRegister() {
  useEffect(() => {
    polyfillCountryFlagEmojis(FLAG_FONT, "/fonts/TwemojiCountryFlags.woff2");
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js").catch(() => null);
  }, []);
  return null;
}
