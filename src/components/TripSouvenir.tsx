"use client";

import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormError } from "@/components/ui/FormError";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { FIELD_CLASS_NAME } from "@/components/ui/Input";
import { apiDownload } from "@/client/session";
import { shrinkPhoto } from "@/client/photo";
import { downloadFile } from "@/client/tripExport";
import { exportFileName } from "@/lib/fileName";
import { parseDay, tripDays } from "@/lib/tripDates";
import { SOUVENIR_MAX_PHOTOS, SOUVENIR_PHOTO_MAX_BYTES } from "@/schemas/trip.schema";

type Photo = { file: File; preview: string; day: string };
const ERRORS = ["FILE_TOO_LARGE", "UNSUPPORTED_FILE", "TOO_MANY_REQUESTS", "PASS_REQUIRED", "PHOTO_UNREADABLE", "INTERNAL_ERROR"] as const;
type SouvenirError = (typeof ERRORS)[number];

// Carnet souvenir (onglet Après, pass voyage) : le voyageur choisit ses photos et leur jour, le serveur génère le PDF
// et ne garde rien. Photos réduites dans le navigateur (JPEG) avant l'envoi ; elles ne quittent jamais cette page sinon.
export function TripSouvenir({
  tripId,
  trip,
  passActive,
  onLocked,
}: {
  tripId: string;
  trip: { title: string; start_date: string; end_date: string };
  passActive: boolean;
  onLocked: () => void;
}) {
  const t = useTranslations("Planner.souvenir");
  const format = useFormatter();
  const input = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState<"adding" | "generating" | null>(null);
  const [error, setError] = useState<SouvenirError | null>(null);
  const days = tripDays(trip.start_date, trip.end_date);

  // Aperçus (blob:) libérés au départ de la page.
  const previews = useRef<string[]>([]);
  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.currentTarget.files ?? [])].slice(0, SOUVENIR_MAX_PHOTOS - photos.length);
    event.currentTarget.value = "";
    if (files.length === 0) return;
    setBusy("adding");
    setError(null);
    const added: Photo[] = [];
    for (const original of files) {
      const file = await shrinkPhoto(original, SOUVENIR_PHOTO_MAX_BYTES).catch(() => null);
      if (!file) {
        setError("PHOTO_UNREADABLE");
        continue;
      }
      const preview = URL.createObjectURL(file);
      previews.current.push(preview);
      added.push({ file, preview, day: "" });
    }
    setPhotos((current) => [...current, ...added]);
    setBusy(null);
  }

  function remove(index: number) {
    setPhotos((current) => current.filter((_, other) => other !== index));
  }

  async function generate() {
    if (!passActive) return onLocked();
    setBusy("generating");
    setError(null);
    const body = new FormData();
    for (const photo of photos) {
      body.append("photos", photo.file);
      body.append("photoDays", photo.day);
    }
    const result = await apiDownload(`/api/v1/trips/${tripId}/export/souvenir`, { method: "POST", body });
    setBusy(null);
    if ("error" in result) return setError(ERRORS.find((code) => code === result.error) ?? "INTERNAL_ERROR");
    downloadFile(`${exportFileName(trip.title)}-souvenir.pdf`, result.data, "application/pdf");
  }

  return (
    <Card className="flex flex-col gap-5 p-6">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2 font-display text-headline-sm text-ink">
          <Icon name="image" className="size-5 text-accent" />
          {t("title")}
          {!passActive && <span className="rounded-lg bg-surface-muted px-2 py-0.5 text-label-sm text-ink-soft">{t("passOnly")}</span>}
        </h2>
        <p className="text-body-sm text-ink-soft">{t("intro", { max: SOUVENIR_MAX_PHOTOS })}</p>
      </div>

      {photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => (
            <li key={photo.preview} className="flex flex-col gap-2">
              <div className="relative aspect-4/3 overflow-hidden rounded-lg bg-surface-muted">
                {/* Aperçu local (blob) : pas d'optimisation possible. */}
                <Image src={photo.preview} alt={t("photoAlt", { number: index + 1 })} fill unoptimized className="object-cover" />
                <span className="absolute top-1.5 right-1.5 rounded-lg bg-surface/90">
                  <IconButton icon="delete" label={t("remove", { number: index + 1 })} onClick={() => remove(index)} />
                </span>
              </div>
              <select
                value={photo.day}
                aria-label={t("dayLabel", { number: index + 1 })}
                onChange={(event) => {
                  const day = event.target.value;
                  setPhotos((current) => current.map((entry, other) => (other === index ? { ...entry, day } : entry)));
                }}
                className={`h-10 text-body-sm ${FIELD_CLASS_NAME}`}
              >
                <option value="">{t("memoriesPage")}</option>
                {days.map((day, dayIndex) => (
                  <option key={day} value={day}>
                    {t("dayOption", { number: dayIndex + 1, date: format.dateTime(parseDay(day), { day: "numeric", month: "short" }) })}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}

      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => void addPhotos(event)} className="sr-only" tabIndex={-1} />
      <FormError>{error && t(`errors.${error}`)}</FormError>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="mr-auto text-label-sm text-ink-soft">{t("notStored")}</span>
        <Button
          variant="secondary"
          size="sm"
          disabled={busy !== null || photos.length >= SOUVENIR_MAX_PHOTOS}
          onClick={() => input.current?.click()}
          className="gap-1.5"
        >
          <Icon name="add" className="size-4" />
          {busy === "adding" ? t("adding") : t("add")}
        </Button>
        <Button size="sm" disabled={busy !== null} onClick={() => void generate()} className="gap-1.5">
          <Icon name={passActive ? "download" : "lock"} className="size-4" />
          {busy === "generating" ? t("generating") : t("generate")}
        </Button>
      </div>
    </Card>
  );
}
