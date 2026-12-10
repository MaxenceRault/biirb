"use client";

import { useState } from "react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { CATEGORY_ICONS, parseDay, type ItemCategory } from "@/components/TripPlanner";
import { timeLabel } from "@/lib/tripDates";

// Renvoyé par GET /trips/[id] (group.votes) : votes en cours, puis résultats des dernières 24 h.
export type GroupVote = {
  id: number;
  action: "add" | "update" | "delete";
  day: string;
  start_time: string;
  duration_minutes: number | null;
  title: string;
  category: ItemCategory;
  target: { id: number; day: string; start_time: string; title: string } | null;
  // null : proposée par Biirbou.
  proposer: string | null;
  status: "pending" | "accepted" | "rejected";
  vote_deadline: string;
  decided_at: string | null;
  in_favor: number;
  against: number;
  mine: boolean | null;
};

// Pour / Contre d'un membre (lecteur compris) ; la même voix une seconde fois la retire. Planning et panneau Biirbou.
export function VoteButtons({
  inFavor,
  against,
  mine,
  disabled = false,
  onVote,
}: {
  inFavor: number;
  against: number;
  mine: boolean | null;
  disabled?: boolean;
  onVote: (value: boolean | null) => Promise<unknown>;
}) {
  const t = useTranslations("Planner.groupVotes");
  const [pending, setPending] = useState(false);

  async function vote(value: boolean) {
    setPending(true);
    await onVote(mine === value ? null : value);
    setPending(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("label")}>
      {([true, false] as const).map((value) => (
        <button
          key={String(value)}
          type="button"
          aria-pressed={mine === value}
          disabled={disabled || pending}
          onClick={() => void vote(value)}
          className={`rounded-full border px-3 py-1.5 text-label-sm transition focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none disabled:cursor-default ${
            mine === value ? "border-ink bg-ink text-surface" : "border-line text-ink-soft hover:text-ink disabled:hover:text-ink-soft"
          }`}
        >
          {t(value ? "inFavor" : "against", { count: value ? inFavor : against })}
        </button>
      ))}
    </div>
  );
}

// Fin du vote ou résultat d'une proposition mise au vote (planning et panneau Biirbou).
export function VoteStatus({ status, deadline, decidedAt }: { status: GroupVote["status"]; deadline: string; decidedAt: string | null }) {
  const t = useTranslations("Planner.groupVotes");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  if (status === "pending") {
    return (
      <span className="flex items-center gap-1 text-label-sm text-ink-soft">
        <Icon name="clock" className="size-3.5 shrink-0" />
        {t("endsIn", { when: format.relativeTime(new Date(deadline), now) })}
      </span>
    );
  }
  if (status === "accepted") {
    return (
      <span className="flex items-center gap-1 text-label-sm text-accent">
        <Icon name="check" className="size-3.5 shrink-0" />
        {t("passed")}
      </span>
    );
  }
  return <span className="text-label-sm text-ink-soft">{t(decidedAt ? "rejected" : "outdated")}</span>;
}

// Voyage de groupe : chaque proposition (de Biirbou ou d'un membre) s'applique seulement si le groupe vote pour.
// Résultats retirés de la carte par le voyageur, propres à ce navigateur (le résultat reste dans la discussion de Biirbou).
const dismissedKey = (tripId: string) => `biirb-dismissed-votes:${tripId}`;
const DISMISSED_MAX = 100;

function readDismissed(tripId: string): number[] {
  try {
    const ids: unknown = JSON.parse(window.localStorage.getItem(dismissedKey(tripId)) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id): id is number => Number.isInteger(id)) : [];
  } catch {
    return [];
  }
}

export function TripGroupVotes({
  tripId,
  votes,
  members,
  days,
  onVote,
}: {
  tripId: string;
  votes: GroupVote[];
  members: number;
  days: string[];
  onVote: (vote: GroupVote, value: boolean | null) => Promise<unknown>;
}) {
  const t = useTranslations("Planner.groupVotes");
  const tc = useTranslations("Planner.chat");
  const format = useFormatter();
  const [dismissed, setDismissed] = useState(() => readDismissed(tripId));
  const shown = votes.filter((vote) => vote.status === "pending" || !dismissed.includes(vote.id));
  const open = votes.filter((vote) => vote.status === "pending").length;

  // Un vote décidé (adopté, refusé ou plus applicable) se retire de la carte ; un vote en cours, jamais.
  function dismiss(vote: GroupVote) {
    const next = [...dismissed, vote.id].slice(-DISMISSED_MAX);
    setDismissed(next);
    try {
      window.localStorage.setItem(dismissedKey(tripId), JSON.stringify(next));
    } catch {
      // Stockage indisponible (navigation privée) : retiré pour cette visite seulement.
    }
  }

  if (shown.length === 0) return null;

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-headline-sm text-ink">{t("title", { count: open })}</h2>
        <p className="text-body-sm text-ink-soft">{t("rule", { members })}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {shown.map((vote) => (
          <li key={vote.id} className={`flex flex-col gap-1.5 rounded-lg border border-line p-3 ${vote.status === "pending" ? "" : "opacity-70"}`}>
            <div className="flex items-start justify-between gap-2">
              <span className="flex flex-wrap items-center gap-1.5 text-label-sm text-ink-soft">
                <Badge tone={vote.action === "delete" ? "danger" : vote.action === "update" ? "accent" : "neutral"}>{tc(`actions.${vote.action}`)}</Badge>
                <Icon name={CATEGORY_ICONS[vote.category]} className="size-4" />
                {tc("suggestionWhen", {
                  number: days.indexOf(vote.day) + 1,
                  date: format.dateTime(parseDay(vote.day), { day: "numeric", month: "short" }),
                  time: timeLabel(vote.start_time, vote.duration_minutes),
                })}
              </span>
              {vote.status !== "pending" && <IconButton icon="close" label={t("dismiss", { title: vote.title })} onClick={() => dismiss(vote)} />}
            </div>
            <span className={`font-display text-label-lg text-ink ${vote.action === "delete" ? "line-through" : ""}`}>{vote.title}</span>
            {vote.action === "update" && vote.target && (
              <span className="text-label-sm text-ink-soft">
                {tc("before", {
                  date: format.dateTime(parseDay(vote.target.day), { day: "numeric", month: "short" }),
                  time: vote.target.start_time,
                  title: vote.target.title,
                })}
              </span>
            )}
            <span className="text-label-sm text-ink-soft">{vote.proposer ? t("by", { name: vote.proposer }) : t("byBiirbou")}</span>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <VoteButtons
                inFavor={vote.in_favor}
                against={vote.against}
                mine={vote.mine}
                disabled={vote.status !== "pending"}
                onVote={(value) => onVote(vote, value)}
              />
              <VoteStatus status={vote.status} deadline={vote.vote_deadline} decidedAt={vote.decided_at} />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
