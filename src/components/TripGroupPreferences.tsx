"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TripPreferenceSliders } from "@/components/TripPreferenceSliders";
import type { GroupVote } from "@/components/TripGroupVotes";
import type { GroupSynthesis } from "@/lib/tripGroup";
import type { TripPreferences } from "@/schemas/trip.schema";

// Renvoyé par GET /trips/[id] (null : voyage à un seul membre). suggested : style choisi à l'accueil, pour préremplir.
// votes : propositions au vote du groupe (en cours, puis résultats récents).
export type TripGroupData = { members: number; mine: TripPreferences | null; suggested: TripPreferences | null; synthesis: GroupSynthesis; votes: GroupVote[] };

// Voyage de groupe (#44, #45) : chacun règle les mêmes curseurs qu'à la création (jamais de texte ni de donnée de santé) ;
// synthèse anonyme (nombres, jamais qui a choisi quoi), la même que celle que reçoit Biirbou, qui propose des compromis
// quand le groupe est partagé (#46). Lecteurs compris.
export function TripGroupCard({ group, mutate }: { group: TripGroupData; mutate: (path: string, method: string, body?: unknown) => Promise<boolean> }) {
  const t = useTranslations("Planner.group");
  const tp = useTranslations("Planner.preferences");
  const [editing, setEditing] = useState(false);
  const initial = group.mine ?? group.suggested ?? {};
  const [draft, setDraft] = useState<TripPreferences>(initial);
  const [pending, setPending] = useState(false);
  const leans = group.synthesis.entries.flatMap((entry) => (entry.kind === "lean" ? [entry] : []));
  const splits = group.synthesis.entries.flatMap((entry) => (entry.kind === "split" ? [entry] : []));
  const level = (key: (typeof leans)[number]["key"], value: number) => tp(`${key}.levels.${value + 2}`);

  async function save() {
    setPending(true);
    if (await mutate("/preferences", "PUT", draft)) setEditing(false);
    setPending(false);
  }

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-headline-sm text-ink">{t("title")}</h2>
        <p className="text-body-sm text-ink-soft">{t("answered", { answered: group.synthesis.answered, members: group.members })}</p>
      </div>

      {group.synthesis.answered < 2 ? (
        <p className="text-body-sm text-ink-soft">{t("waiting")}</p>
      ) : (
        <>
          {leans.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h3 className="font-display text-label-md text-ink">{t("agree")}</h3>
              <ul className="flex flex-col gap-1 text-body-sm text-ink">
                {leans.map((entry) => (
                  <li key={entry.key}>
                    {tp(`${entry.key}.label`)} : {level(entry.key, entry.level)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {splits.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h3 className="font-display text-label-md text-ink">{t("split")}</h3>
              <ul className="flex flex-col gap-1 text-body-sm text-ink">
                {splits.map((entry) => (
                  <li key={entry.key}>
                    {tp(`${entry.key}.label`)} :{" "}
                    {t("sides", {
                      low: entry.low.count,
                      lowLabel: level(entry.key, entry.low.level),
                      high: entry.high.count,
                      highLabel: level(entry.key, entry.high.level),
                    })}
                  </li>
                ))}
              </ul>
              <p className="text-label-sm text-ink-soft">{t("compromise")}</p>
            </div>
          )}
        </>
      )}

      {editing ? (
        <div className="flex flex-col gap-4">
          {!group.mine && group.suggested && <p className="text-label-sm text-ink-soft">{t("fromProfile")}</p>}
          <TripPreferenceSliders value={draft} onChange={setDraft} compact />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setDraft(initial);
                setEditing(false);
              }}
            >
              {t("close")}
            </Button>
            <Button size="sm" disabled={pending} onClick={() => void save()}>
              {t("save")}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setEditing(true)} className="self-start">
          {t(group.mine ? "edit" : "give")}
        </Button>
      )}
      <p className="text-label-sm text-ink-soft">{t("privacy")}</p>
    </Card>
  );
}
