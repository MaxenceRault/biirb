"use client";

import { Link } from "@/i18n/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { apiFetch } from "@/client/session";
import type { Place } from "@/client/hooks/usePlaceSearch";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormError } from "@/components/ui/FormError";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { Input } from "@/components/ui/Input";
import { ReasoningText } from "@/components/ui/ReasoningText";
import { CATEGORY_ICONS } from "@/components/TripPlanner";
import type { TripItemCategory } from "@/schemas/trip.schema";

export type PostTripPost = { id: number; slug: string; title: string; archetype: string | null; destination: Place | null; days: number };
type ExtractedItem = { title: string; category: TripItemCategory; place_name: string | null; uncertain: boolean; duplicate: boolean };
type Row = ExtractedItem & { key: number; kept: boolean };
export type PostTripChoice = { post: PostTripPost; items: { title: string; category: TripItemCategory }[] };

const KNOWN_ERRORS = ["NOT_FOUND", "AI_UNAVAILABLE", "DAILY_LIMIT_REACHED", "AI_DISABLED", "TOO_MANY_REQUESTS"];
// Même limite que le serveur (createTripSchema).
const TITLE_MAX = 120;

// « Reprendre ce voyage » (#85, #86) : Biirbou repère les lieux et activités du récit, le voyageur garde, corrige ou
// retire chacun (à vérifier et doublons décochés d'avance), puis le formulaire du voyage est prérempli.
export function TripFromPost({ postId, onUse, onCancel }: { postId: number; onUse: (choice: PostTripChoice) => void; onCancel: () => void }) {
  const t = useTranslations("Planner.fromPost");
  const [state, setState] = useState<{ status: "reading" } | { status: "review"; post: PostTripPost; rows: Row[] } | { status: "error"; code: string }>({
    status: "reading",
  });

  useEffect(() => {
    let active = true;
    apiFetch<{ post: PostTripPost; items: ExtractedItem[] }>("/api/v1/trips/from-post", { method: "POST", body: { postId } }).then((result) => {
      if (!active) return;
      if ("error" in result) return setState({ status: "error", code: KNOWN_ERRORS.includes(result.error) ? result.error : "generic" });
      const rows = result.data.items.map((item, key) => ({ ...item, key, kept: !item.uncertain && !item.duplicate }));
      setState({ status: "review", post: result.data.post, rows });
    });
    return () => {
      active = false;
    };
  }, [postId]);

  if (state.status === "reading") return <ReasoningText phrases={t.raw("reading") as string[]} />;
  if (state.status === "error") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <FormError>{t(`errors.${state.code}`)}</FormError>
        <Button variant="secondary" size="sm" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    );
  }

  const { post, rows } = state;
  const update = (key: number, change: Partial<Row>) => setState({ ...state, rows: rows.map((row) => (row.key === key ? { ...row, ...change } : row)) });
  const kept = rows.filter((row) => row.kept && row.title.trim());

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-label-lg text-ink">
          {t.rich("title", {
            post: () => (
              <Link href={`/post/${post.slug}`} className="text-accent hover:underline">
                {post.title}
              </Link>
            ),
          })}
        </h3>
        <p className="text-body-sm text-ink-soft">{t("intro", { days: post.days })}</p>
      </div>
      {rows.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {rows.map((row) => (
            <li key={row.key} className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2">
              <Checkbox checked={row.kept} onChange={(event) => update(row.key, { kept: event.currentTarget.checked })}>
                <span className="sr-only">{t("keep", { title: row.title })}</span>
              </Checkbox>
              <Icon name={CATEGORY_ICONS[row.category]} className="size-4 shrink-0 text-ink-soft" />
              <Input
                value={row.title}
                maxLength={TITLE_MAX}
                aria-label={t("edit")}
                onChange={(event) => update(row.key, { title: event.currentTarget.value })}
                className="h-9 min-w-0 flex-1 bg-surface px-2 text-body-sm"
              />
              {row.uncertain && (
                <Badge tone="danger" title={t("uncertainHint")}>
                  {t("uncertain")}
                </Badge>
              )}
              {row.duplicate && <Badge title={t("duplicateHint")}>{t("duplicate")}</Badge>}
              <IconButton icon="close" label={t("remove", { title: row.title })} onClick={() => setState({ ...state, rows: rows.filter((other) => other.key !== row.key) })} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-sm text-ink-soft">{t("empty")}</p>
      )}
      <p className="text-label-sm text-ink-soft">{t("hint")}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button size="sm" onClick={() => onUse({ post, items: kept.map(({ title, category }) => ({ title: title.trim(), category })) })} className="gap-1.5">
          <Icon name="check" className="size-4" />
          {t("use", { count: kept.length })}
        </Button>
      </div>
    </Card>
  );
}
