"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { apiFetch } from "@/client/session";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";

type CreatorStats = {
  views30d: number;
  viewsTotal: number;
  stories: { id: number; title: string; slug: string; views_30d: number; views_total: number }[];
};

export type CreatorState = {
  creator: boolean;
  stories: number;
  eligible: boolean;
  request: "pending" | "approved" | "rejected" | null;
  min: number;
};

// Mon profil : statut créateur (demandé dès 5 récits visibles, accordé par un admin) et, une fois créateur, vues de mes
// récits. Les vues sont des compteurs anonymes (jamais qui a lu), visibles par moi seul.
export function CreatorPanel({ creator }: { creator: CreatorState }) {
  const t = useTranslations("Creator");
  const [stats, setStats] = useState<CreatorStats | null>(null);
  const [request, setRequest] = useState(creator.request);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setPending(true);
    setError(null);
    const result = await apiFetch("/api/v1/users/me/creator-request", { method: "POST" });
    setPending(false);
    if ("error" in result) {
      return setError(t(`errors.${["NOT_ELIGIBLE", "REQUEST_PENDING", "ALREADY_CREATOR"].includes(result.error) ? result.error : "INTERNAL_ERROR"}`));
    }
    setRequest("pending");
  }

  useEffect(() => {
    if (!creator.creator) return;
    let cancelled = false;
    void apiFetch<CreatorStats>("/api/v1/users/me/stats").then((result) => {
      if (!cancelled && "data" in result) setStats(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [creator.creator]);

  if (!creator.creator) {
    return (
      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-start gap-3">
          <Icon name="sparkles" className="mt-0.5 size-5 shrink-0 text-ink-soft" />
          <p className="text-body-md text-ink-soft">
            {!creator.eligible
              ? t("progress", { remaining: creator.min - creator.stories, min: creator.min })
              : request === "pending"
                ? t("requestPending")
                : t(request === "rejected" ? "requestRejected" : "eligible")}
          </p>
        </div>
        {creator.eligible && request !== "pending" && (
          <Button size="sm" onClick={() => void ask()} disabled={pending} className="self-start">
            {t("request")}
          </Button>
        )}
        <FormError>{error}</FormError>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="accent">
          <Icon name="sparkles" className="size-3.5" />
          {t("badge")}
        </Badge>
        <h2 className="font-display text-headline-sm text-ink">{t("statsTitle")}</h2>
      </div>
      {stats === null ? (
        <p className="text-body-sm text-ink-soft">{t("loading")}</p>
      ) : (
        <>
          <p className="text-body-md text-ink">{t("views", { last30: stats.views30d, total: stats.viewsTotal })}</p>
          {stats.stories.length > 0 && (
            <ol className="flex flex-col gap-1.5">
              {stats.stories.map((story) => (
                <li key={story.id} className="flex items-baseline justify-between gap-3 text-body-sm">
                  <Link href={`/post/${story.slug}`} className="truncate font-medium text-ink hover:underline">
                    {story.title}
                  </Link>
                  <span className="shrink-0 text-ink-soft tabular-nums">{t("storyViews", { last30: story.views_30d, total: story.views_total })}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="text-label-sm text-ink-soft">{t("privacy")}</p>
        </>
      )}
    </Card>
  );
}
