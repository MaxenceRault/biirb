"use client";

import { Fragment, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { OnlineOnly } from "@/components/ui/OnlineOnly";
import { Textarea } from "@/components/ui/Textarea";
import { TRIP_ITEM_NOTE_MAX, TRIP_NOTES_MAX } from "@/schemas/trip.schema";

type Mutate = (path: string, method: string, body?: unknown) => Promise<boolean>;

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/g;
// Ponctuation collée à la fin d'une adresse (« voir https://…). ») : hors du lien.
const TRAILING = /[.,;:!?)\]]+$/;

// Texte d'une note : les adresses http(s) deviennent des liens (nouvel onglet, sans référent), tout le reste reste du
// texte. Jamais de HTML : React échappe chaque morceau.
export function NoteText({ text }: { text: string }) {
  return (
    <p className="text-body-sm break-words whitespace-pre-line text-ink">
      {text.split(URL_PATTERN).map((part, index) => {
        if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
        const trailing = part.match(TRAILING)?.[0] ?? "";
        const url = part.slice(0, part.length - trailing.length);
        return (
          <Fragment key={index}>
            <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="text-accent underline underline-offset-2 hover:opacity-80">
              {url}
            </a>
            {trailing}
          </Fragment>
        );
      })}
    </p>
  );
}

function NoteForm({
  label,
  initial,
  maxLength,
  rows,
  onSave,
  onCancel,
}: {
  label: string;
  initial: string | null;
  maxLength: number;
  rows: number;
  onSave: (value: string) => Promise<boolean>;
  onCancel: () => void;
}) {
  const t = useTranslations("Planner");
  const id = useId();
  const [pending, setPending] = useState(false);

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const value = String(new FormData(event.currentTarget).get("note") ?? "");
        setPending(true);
        if (await onSave(value)) onCancel();
        setPending(false);
      }}
      className="flex flex-col gap-2"
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Textarea id={id} name="note" defaultValue={initial ?? ""} maxLength={maxLength} rows={rows} placeholder={t("notes.placeholder")} autoFocus />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" onClick={onCancel}>
          {t("item.cancel")}
        </Button>
        <OnlineOnly>
          <Button type="submit" size="sm" disabled={pending}>
            {t("item.save")}
          </Button>
        </OnlineOnly>
      </div>
    </form>
  );
}

// Bloc-notes du voyage : écrit par les voyageurs (jamais par Biirbou, qui ne le lit pas), visible par tous les membres.
export function TripNotepad({ notes, canEdit, mutate }: { notes: string | null; canEdit: boolean; mutate: Mutate }) {
  const t = useTranslations("Planner");
  const [editing, setEditing] = useState(false);

  return (
    <Card className="p-0">
      <details open={Boolean(notes) || undefined} className="group flex flex-col">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg p-5 focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          <Icon name="note" className="size-5 text-accent" />
          <span className="flex-1 font-display text-headline-sm text-ink">{t("notes.tripTitle")}</span>
          <span className="text-label-md text-ink-soft group-open:hidden">{t("notes.show")}</span>
          <span className="hidden text-label-md text-ink-soft group-open:inline">{t("notes.hide")}</span>
        </summary>
        <div className="flex flex-col gap-3 px-5 pb-5">
          <p className="text-label-sm text-ink-soft">{t("notes.tripHint")}</p>
          {editing ? (
            <NoteForm
              label={t("notes.tripTitle")}
              initial={notes}
              maxLength={TRIP_NOTES_MAX}
              rows={8}
              onSave={(value) => mutate("", "PATCH", { notes: value })}
              onCancel={() => setEditing(false)}
            />
          ) : notes ? (
            <NoteText text={notes} />
          ) : (
            <p className="text-body-sm text-ink-soft">{t("notes.tripEmpty")}</p>
          )}
          {canEdit && !editing && (
            <OnlineOnly>
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)} className="self-start">
                <Icon name="edit" className="size-4" />
                {notes ? t("notes.edit") : t("notes.add")}
              </Button>
            </OnlineOnly>
          )}
        </div>
      </details>
    </Card>
  );
}

// Note d'une activité (lien, heure de rendez-vous, consignes…) : cachée par défaut, affichée au clic, même hors ligne.
// Éditeurs : modifiable même si l'activité est verrouillée ou le voyage terminé (ce n'est pas le programme).
export function ItemNote({ itemId, title, note, canEdit, mutate }: { itemId: number; title: string; note: string | null; canEdit: boolean; mutate: Mutate }) {
  const t = useTranslations("Planner");
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);

  if (!note && !canEdit) return null;
  if (editing) {
    return (
      <div className="mt-1">
        <NoteForm
          label={t("notes.itemLabel", { title })}
          initial={note}
          maxLength={TRIP_ITEM_NOTE_MAX}
          rows={3}
          onSave={(value) => mutate(`/items/${itemId}/note`, "PUT", { note: value })}
          onCancel={() => setEditing(false)}
        />
      </div>
    );
  }
  if (!note) {
    return (
      <OnlineOnly>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="flex items-center gap-1 self-start rounded text-label-sm text-ink-soft hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
        >
          <Icon name="note" className="size-3.5" />
          {t("notes.itemAdd")}
        </button>
      </OnlineOnly>
    );
  }
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="group self-stretch">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded text-label-sm font-medium text-accent hover:underline focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <Icon name="note" className="size-3.5" />
        {open ? t("notes.itemHide") : t("notes.itemShow")}
      </summary>
      <div className="mt-1.5 flex flex-col gap-2 rounded-lg border border-line bg-surface p-3">
        <NoteText text={note} />
        {canEdit && (
          <OnlineOnly>
            <button type="button" onClick={() => setEditing(true)} className="self-start text-label-sm font-medium text-accent hover:underline">
              {t("notes.edit")}
            </button>
          </OnlineOnly>
        )}
      </div>
    </details>
  );
}
