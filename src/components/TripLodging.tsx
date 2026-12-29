"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";

export type TripLodging = { day: string; title: string; address: string | null; url: string | null };
type Mutate = (path: string, method: string, body?: unknown) => Promise<boolean>;

// Bloc « Logement » en bas d'une journée : où dort le voyageur ce soir-là (titre, adresse, lien de la réservation),
// pour ne pas chercher sa réservation dans d'autres apps. Lien https uniquement (vérifié par le serveur), ouvert à part.
export function LodgingBlock({
  day,
  lodging,
  previous,
  canEdit,
  mutate,
}: {
  day: string;
  lodging: TripLodging | null;
  // Logement de la veille : « Même logement que la veille » en un clic.
  previous: TripLodging | null;
  canEdit: boolean;
  mutate: Mutate;
}) {
  const t = useTranslations("Planner.lodging");
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);

  async function save(body: { title: string; address: string; url: string }) {
    setPending(true);
    if (await mutate(`/days/${day}/lodging`, "PUT", body)) setEditing(false);
    setPending(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void save({ title: String(form.get("title") ?? ""), address: String(form.get("address") ?? ""), url: String(form.get("url") ?? "") });
  }

  if (editing) {
    return (
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 rounded-lg border border-line p-4">
        <p className="flex items-center gap-2 font-display text-label-lg text-ink">
          <Icon name="hotel" className="size-4.5 text-ink-soft" />
          {t("title")}
        </p>
        <Field id={`lodging-title-${day}`} label={t("name")}>
          <Input id={`lodging-title-${day}`} name="title" defaultValue={lodging?.title ?? ""} maxLength={100} placeholder={t("namePlaceholder")} required />
        </Field>
        <Field id={`lodging-address-${day}`} label={t("address")}>
          <Input id={`lodging-address-${day}`} name="address" defaultValue={lodging?.address ?? ""} maxLength={300} placeholder={t("addressPlaceholder")} />
        </Field>
        <Field id={`lodging-url-${day}`} label={t("url")}>
          <Input id={`lodging-url-${day}`} name="url" type="url" defaultValue={lodging?.url ?? ""} maxLength={500} placeholder="https://" pattern="https://.+" />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
            {t("cancel")}
          </Button>
          <Button type="submit" size="sm" disabled={pending}>
            {t("save")}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-line p-4">
      <p className="flex items-center gap-2 font-display text-label-lg text-ink">
        <Icon name="hotel" className="size-4.5 text-ink-soft" />
        {lodging ? t("tonight", { title: lodging.title }) : t("title")}
      </p>
      {lodging ? (
        <div className="flex flex-col gap-1.5 text-body-sm">
          {lodging.address && (
            <a
              href={`https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: lodging.address })}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-1.5 text-ink-soft hover:text-ink hover:underline"
            >
              <Icon name="pin" className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0 break-words">{lodging.address}</span>
            </a>
          )}
          {lodging.url && (
            <a href={lodging.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-1.5 font-medium text-ink underline decoration-ink-soft/40 underline-offset-2 hover:decoration-ink">
              <Icon name="book" className="size-4 shrink-0" />
              {t("booking")}
            </a>
          )}
        </div>
      ) : (
        <p className="text-body-sm text-ink-soft">{t("empty")}</p>
      )}
      {canEdit && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <button type="button" onClick={() => setEditing(true)} className="text-label-md font-medium text-ink underline decoration-ink-soft/40 underline-offset-2 hover:decoration-ink">
            {lodging ? t("edit") : t("add")}
          </button>
          {!lodging && previous && (
            <button
              type="button"
              disabled={pending}
              onClick={() => void save({ title: previous.title, address: previous.address ?? "", url: previous.url ?? "" })}
              className="text-label-md font-medium text-ink-soft hover:text-ink hover:underline"
            >
              {t("sameAsYesterday", { title: previous.title })}
            </button>
          )}
          {lodging && (
            <button
              type="button"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                await mutate(`/days/${day}/lodging`, "DELETE");
                setPending(false);
              }}
              className="text-label-md font-medium text-ink-soft hover:text-ink hover:underline"
            >
              {t("remove")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
