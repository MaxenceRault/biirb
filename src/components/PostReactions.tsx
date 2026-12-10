"use client";

import { useRouter } from "@/i18n/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { CollectionPicker } from "@/components/CollectionPicker";
import {
  getReaction,
  setReactionFromServer,
  setReactionFromUser,
  subscribeReactions,
  type ReactionState,
} from "@/client/reactions-store";
import { apiFetch, getSessionSnapshot, loginPath, subscribeSession } from "@/client/session";

type Kind = "like" | "save";

type PostReactionsProps = {
  postId: number;
  initialLikeCount: number;
  // false : le parent charge l'état de plusieurs posts à la fois (feed).
  loadViewer?: boolean;
  // Téléphone : « Enregistrer » en icône seule, pour tenir sur une ligne avec « Découvrir ce voyage ».
  compact?: boolean;
};

// Mise à jour optimiste : l'interface revient en arrière si l'API refuse.
export function PostReactions({ postId, initialLikeCount, loadViewer = true, compact = false }: PostReactionsProps) {
  const t = useTranslations("Post");
  const router = useRouter();
  const [pending, setPending] = useState<Kind | null>(null);
  // Réaction que le voyageur vient d'activer : seule elle s'anime (pas l'état relu au chargement).
  const [animated, setAnimated] = useState<Kind | null>(null);
  const [picking, setPicking] = useState(false);
  const stored = useSyncExternalStore(
    subscribeReactions,
    () => getReaction(postId),
    () => undefined,
  );
  const reactions: ReactionState = stored ?? { likeCount: initialLikeCount, liked: false, saved: false };
  // Token dans le navigateur : session inconnue pendant le rendu serveur.
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => null);

  useEffect(() => {
    if (!loadViewer || !getSessionSnapshot()) return;
    let cancelled = false;

    apiFetch<ReactionState>(`/api/v1/posts/${postId}/reactions`).then((result) => {
      if (!cancelled && !("error" in result)) setReactionFromServer(postId, result.data);
    });

    return () => {
      cancelled = true;
    };
  }, [postId, loadViewer]);

  async function toggle(kind: Kind) {
    if (!getSessionSnapshot()) return router.push(loginPath());

    const previous = reactions;
    const active = kind === "like" ? !reactions.liked : !reactions.saved;
    setAnimated(active ? kind : null);
    setReactionFromUser(
      postId,
      kind === "like"
        ? { ...reactions, liked: active, likeCount: Math.max(0, reactions.likeCount + (active ? 1 : -1)) }
        : { ...reactions, saved: active },
    );

    setPending(kind);
    const result = await apiFetch<ReactionState>(`/api/v1/posts/${postId}/${kind}`, {
      method: active ? "PUT" : "DELETE",
    });
    setPending(null);

    if ("error" in result) {
      setReactionFromUser(postId, previous);
      if (result.error === "UNAUTHORIZED") router.push(loginPath());
      return;
    }
    setReactionFromUser(postId, result.data);
    if (kind === "save") setPicking(result.data.saved);
  }

  if (!session) {
    return (
      <p
        aria-label={t("likeCount", { count: reactions.likeCount })}
        className="inline-flex h-9 items-center gap-1.5 font-display text-label-md text-ink-soft"
      >
        <Icon name="heart" className="size-4" />
        <span aria-hidden="true">{reactions.likeCount}</span>
      </p>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Button
        variant="secondary"
        size="sm"
        aria-pressed={reactions.liked}
        aria-label={t(reactions.liked ? "unlike" : "like", { count: reactions.likeCount })}
        disabled={pending === "like"}
        onClick={() => toggle("like")}
      >
        <Icon
          name={reactions.liked ? "heartFilled" : "heart"}
          className={`size-4 ${reactions.liked ? "text-accent" : ""} ${reactions.liked && animated === "like" ? "motion-safe:animate-icon-pop" : ""}`}
        />
        <span aria-hidden="true">{reactions.likeCount}</span>
      </Button>
      <span className="relative inline-flex items-center gap-1">
      <Button
        variant="secondary"
        size="sm"
        aria-pressed={reactions.saved}
        disabled={pending === "save"}
        onClick={() => toggle("save")}
      >
        <Icon
          name={reactions.saved ? "bookmarkFilled" : "bookmark"}
          className={`size-4 ${reactions.saved ? "text-accent" : ""} ${reactions.saved && animated === "save" ? "motion-safe:animate-icon-fill" : ""}`}
        />
        <span className={compact ? "max-sm:sr-only" : undefined}>{t(reactions.saved ? "saved" : "save")}</span>
      </Button>
      {reactions.saved && (
        <Button variant="secondary" size="sm" aria-expanded={picking} aria-label={t("collections")} onClick={() => setPicking((open) => !open)}>
          <Icon name="chevronDown" className="size-4" />
        </Button>
      )}
      {picking && reactions.saved && <CollectionPicker postId={postId} onClose={() => setPicking(false)} />}
      </span>
    </div>
  );
}
