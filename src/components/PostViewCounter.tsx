"use client";

import { useEffect, useRef } from "react";
import { apiFetch } from "@/client/session";

// Vue d'un récit pour les statistiques de son créateur : envoyée une fois à l'affichage. Connecté : avec le token, pour
// que la vue de l'auteur ne compte pas ; visiteur : sans. Échec ignoré, jamais visible.
export function PostViewCounter({ postId }: { postId: number }) {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    const path = `/api/v1/posts/${postId}/view`;
    void apiFetch(path, { method: "POST" }).then((result) => {
      if ("error" in result && result.error === "UNAUTHORIZED") void fetch(path, { method: "POST" }).catch(() => {});
    });
  }, [postId]);

  return null;
}
