"use client";

import { Link, useRouter } from "@/i18n/navigation";
import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { JSONContent } from "@tiptap/react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Autocomplete, type Suggestion } from "@/components/ui/Autocomplete";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Label } from "@/components/ui/Label";
import { FIELD_CLASS_NAME, Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { RichTextEditor, type RichTextEditorHandle } from "@/components/RichTextEditor";
import { TripContextBar } from "@/components/TripContextBar";
import type { Archetype } from "@/lib/posts";
import { apiFetch, getSessionSnapshot, loginPath } from "@/client/session";
import { shrinkPhoto } from "@/client/photo";
import { PHOTO_MAX_BYTES } from "@/schemas/post.schema";
import { usePlaceSearch, type Place } from "@/client/hooks/usePlaceSearch";
import { storyDraft, type StoryDraftInput, type StoryDraftLabels, type StoryWriting } from "@/lib/tripStory";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import type { TripStoryData } from "@/components/TripStory";

type PostEditorFormProps = {
  archetypes: readonly Archetype[];
  // « Raconter mon voyage » (/post/new?trip=<uuid>) : formulaire prérempli à partir de ce voyage.
  fromTrip: string | null;
};

// Champs du voyage utiles au récit (GET /api/v1/trips/{id}).
type TripForStory = {
  trip: {
    title: string;
    start_date: string;
    end_date: string;
    traveler_count: number;
    archetype: { slug: string };
    destinations: { country_code: string; place_id: number | null; name: string; label: string }[];
  };
  items: StoryDraftInput["items"];
  journal: StoryDraftInput["journal"];
  story: TripStoryData | null;
};

type Prefill = {
  tripId: string;
  tripTitle: string;
  // Données du premier jet, réutilisées quand Biirbou écrit ses textes (même mise en page).
  draft: StoryDraftInput;
  labels: StoryDraftLabels;
  title: string;
  shortDescription: string;
  body: JSONContent[];
  places: Place[];
  context: { startDate: string; endDate: string; travelers: number; archetype: string };
};

// Alignées sur les colonnes de la table post.
const TITLE_MAX = 100;
const PHOTO_ALT_MAX = 200;
const SHORT_DESCRIPTION_MAX = 252;
const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
const API_ERRORS = ["EMPTY_BODY", "INVALID_INPUT", "TOO_MANY_REQUESTS", "PAYLOAD_TOO_LARGE", "CONTENT_REJECTED", "UNAUTHORIZED", "INTERNAL_ERROR"] as const;
type ApiError = (typeof API_ERRORS)[number];
const DRAFT_ERRORS = ["DAILY_LIMIT_REACHED", "TOO_MANY_REQUESTS", "AI_DISABLED", "AI_UNAVAILABLE", "INVALID_INPUT"] as const;
type DraftError = (typeof DRAFT_ERRORS)[number];

export function PostEditorForm({ archetypes, fromTrip }: PostEditorFormProps) {
  const prefill = useTripPrefill(fromTrip);
  if (prefill === "loading") return <Card className="h-96 animate-pulse bg-surface-muted" />;
  return <PostEditorFields key={prefill ? "trip" : "blank"} archetypes={archetypes} prefill={prefill} />;
}

// Voyage lu avec le token du navigateur ; introuvable ou sans accès : formulaire vide, comme sans ?trip=.
function useTripPrefill(fromTrip: string | null): Prefill | null | "loading" {
  const tt = useTranslations("PostEditor.editor.templates");
  const [prefill, setPrefill] = useState<Prefill | null | "loading">(fromTrip ? "loading" : null);

  useEffect(() => {
    if (!fromTrip) return;
    let cancelled = false;
    apiFetch<TripForStory>(`/api/v1/trips/${fromTrip}`).then((result) => {
      if (cancelled) return;
      if ("error" in result) return setPrefill(null);
      const { trip, items, journal } = result.data;
      const story = result.data.story ?? { highlights: [], message: null, layout: "dayByDay" as const };
      const places = trip.destinations
        .filter((step) => step.place_id !== null)
        .map((step) => ({ id: step.place_id!, kind: "city" as const, country: step.country_code, name: step.name, label: step.label }));
      const draft = { startDate: trip.start_date, endDate: trip.end_date, items, journal, story };
      const labels: StoryDraftLabels = {
        day: (number) => tt("day", { number }),
        dayText: tt("dayText"),
        highlightsTitle: tt("highlightsTitle"),
        highlight: tt("highlight"),
        practicalTitle: tt("practicalTitle"),
        practical: [tt("budget"), tt("transport"), tt("lodging"), tt("tip")],
      };
      setPrefill({
        tripId: fromTrip,
        tripTitle: trip.title,
        draft,
        labels,
        title: trip.title.slice(0, TITLE_MAX),
        shortDescription: (story.message ?? "").slice(0, SHORT_DESCRIPTION_MAX),
        body: storyDraft(draft, labels),
        places,
        context: { startDate: trip.start_date, endDate: trip.end_date, travelers: trip.traveler_count, archetype: trip.archetype.slug },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [fromTrip, tt]);

  return prefill;
}

function PostEditorFields({ archetypes, prefill }: { archetypes: readonly Archetype[]; prefill: Prefill | null }) {
  const t = useTranslations("PostEditor");
  const router = useRouter();
  const photoInput = useRef<HTMLInputElement>(null);
  const bodyEditor = useRef<RichTextEditorHandle>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [photoMissing, setPhotoMissing] = useState(false);
  const [pending, setPending] = useState(false);
  const [pendingReview, setPendingReview] = useState(false);
  const confirm = useConfirm();
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState<DraftError | null>(null);

  // Premier jet par Biirbou (un appel du quota) : remplace le texte du récit, après confirmation.
  async function writeWithBiirbou() {
    if (!prefill) return;
    const confirmed = await confirm({
      title: t("biirbouDraftConfirm.title"),
      message: t("biirbouDraftConfirm.message"),
      confirmLabel: t("biirbouDraftConfirm.action"),
      icon: "sparkles",
    });
    if (!confirmed) return;
    setDrafting(true);
    setDraftError(null);
    const result = await apiFetch<StoryWriting>(`/api/v1/trips/${prefill.tripId}/story/draft`, { method: "POST" });
    setDrafting(false);
    if ("error" in result) return setDraftError(DRAFT_ERRORS.find((code) => code === result.error) ?? "AI_UNAVAILABLE");
    bodyEditor.current?.replaceContent(storyDraft(prefill.draft, prefill.labels, result.data) as JSONContent[]);
  }

  // Confort uniquement : la vraie protection est la vérification du JWT par l'API.
  useEffect(() => {
    if (!getSessionSnapshot()) router.replace(loginPath());
  }, [router]);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    setPhotoMissing(false);
    setPhotoPreview(file ? URL.createObjectURL(file) : null);
  }

  function removePhoto() {
    if (photoInput.current) photoInput.current.value = "";
    setPhotoPreview(null);
  }

  // Les noms des champs suivent le schéma Zod.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    // Champ fichier masqué (sr-only) : la bulle du navigateur s'y accrocherait sans être vue, l'erreur va dans la zone photo.
    const photo = body.get("photo");
    if (!(photo instanceof File) || photo.size === 0) {
      setPhotoMissing(true);
      document.getElementById("post-photo-title")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const story = bodyEditor.current?.getPayload();
    if (!story) return setError("EMPTY_BODY");
    body.set("body", story.body);
    story.photos.forEach((photo) => body.append("bodyPhotos", photo));

    setPending(true);
    setError(null);
    const cover = body.get("photo");
    if (cover instanceof File && cover.size > 0) {
      // Échec de la réduction : la photo d'origine part telle quelle, l'API vérifie sa taille.
      const reduced = await shrinkPhoto(cover, PHOTO_MAX_BYTES).catch(() => null);
      if (reduced) body.set("photo", reduced);
    }
    const result = await apiFetch<{ id: number; slug: string; pendingReview: boolean }>("/api/v1/posts", { method: "POST", body });
    setPending(false);

    if ("error" in result) {
      // Session expirée : le récit reste à l'écran (reconnexion dans un autre onglet, puis « Publier » à nouveau).
      return setError(API_ERRORS.find((code) => code === result.error) ?? "INTERNAL_ERROR");
    }
    // Masqué en attente de modération : la page du récit n'existe pas encore pour le public.
    if (result.data.pendingReview) return setPendingReview(true);
    router.push(`/post/${result.data.slug}`);
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-10">
      {prefill && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-accent/30 bg-surface px-4 py-3 text-body-sm text-ink">
          <Icon name="sparkles" className="size-4 shrink-0 text-accent" />
          <span className="flex-1">{t("fromTrip", { title: prefill.tripTitle })}</span>
          <Button type="button" variant="secondary" size="sm" disabled={drafting} onClick={() => void writeWithBiirbou()} className="shrink-0 gap-1.5">
            <Icon name="sparkles" className="size-4" />
            {drafting ? t("biirbouDrafting") : t("biirbouDraft")}
          </Button>
        </div>
      )}
      {draftError && <FormError>{t(`biirbouDraftErrors.${draftError}`)}</FormError>}
      <div>
        <Label htmlFor="post-title" className="sr-only">
          {t("fields.title")}
        </Label>
        <textarea
          id="post-title"
          name="title"
          rows={1}
          maxLength={TITLE_MAX}
          defaultValue={prefill?.title}
          placeholder={t("fields.titlePlaceholder")}
          required
          className="field-sizing-content w-full resize-none bg-transparent font-display text-display-lg-mobile text-ink placeholder:text-ink-soft/40 focus:outline-none md:text-display-lg"
        />
      </div>

      <TripContextBar
        idPrefix="post"
        archetypes={archetypes}
        initial={prefill ? { ...prefill.context, destinations: prefill.places.slice(0, 1) } : undefined}
      />

      <section aria-labelledby="post-photo-title" className="flex flex-col gap-2">
        <SectionTitle id="post-photo-title" icon="image">
          {t("photo.title")}
        </SectionTitle>
        <Card className="flex flex-col gap-4 p-4">
          {/* Toujours rendu pour que le fichier parte avec le formulaire. */}
          <input
            ref={photoInput}
            id="post-photo"
            name="photo"
            type="file"
            accept={PHOTO_TYPES}
            onChange={handlePhotoChange}
            aria-describedby={photoMissing ? "post-photo-error" : undefined}
            className="peer sr-only"
          />
          {photoPreview ? (
            <div className="relative aspect-2/1 overflow-hidden rounded-lg bg-surface-muted">
              {/* Aperçu local (blob) : pas d'optimisation possible. */}
              <Image src={photoPreview} alt={t("photo.previewAlt")} fill unoptimized className="object-cover" />
              <button
                type="button"
                onClick={removePhoto}
                aria-label={t("photo.remove")}
                className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-lg bg-surface/90 text-error transition hover:bg-surface focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
              >
                <Icon name="delete" className="size-4.5" />
              </button>
            </div>
          ) : (
            <label
              htmlFor="post-photo"
              className="flex aspect-2/1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg bg-surface-muted transition peer-focus-visible:ring-2 peer-focus-visible:ring-accent/25 hover:bg-line/40"
            >
              <span className="mb-1 flex size-11 items-center justify-center rounded-lg bg-surface text-accent shadow-sm">
                <Icon name="image" className="size-6" />
              </span>
              <span className="font-display text-label-md text-ink">{t("photo.add")}</span>
              <span className="px-4 text-center text-body-sm text-ink-soft">{t("photo.hint")}</span>
            </label>
          )}

          <Field id="post-photo-alt" label={t("photo.alt")}>
            <Input
              id="post-photo-alt"
              name="photoAlt"
              maxLength={PHOTO_ALT_MAX}
              placeholder={t("photo.altPlaceholder")}
              required
            />
          </Field>
          {photoMissing && (
            <span id="post-photo-error">
              <FormError>{t("photo.required")}</FormError>
            </span>
          )}
        </Card>
      </section>

      <Card className="flex flex-col gap-6 p-6 md:p-10">
        <Field id="post-short-description" label={t("fields.shortDescription")}>
          <Textarea
            id="post-short-description"
            name="shortDescription"
            maxLength={SHORT_DESCRIPTION_MAX}
            defaultValue={prefill?.shortDescription}
            placeholder={t("fields.shortDescriptionPlaceholder")}
            required
            className="min-h-24"
          />
        </Field>

        <Field id="post-long-description" label={t("fields.longDescription")}>
          <RichTextEditor
            id="post-long-description"
            ref={bodyEditor}
            placeholder={t("fields.longDescriptionPlaceholder")}
            initialContent={prefill?.body}
          />
        </Field>
      </Card>

      <section aria-labelledby="post-tags-title" className="flex flex-col gap-2">
        <SectionTitle id="post-tags-title" icon="check">
          {t("tags.title")}
        </SectionTitle>
        <Card className="p-4">
          <TagsField initial={prefill?.places} />
        </Card>
      </section>

      <div className="flex flex-col items-end gap-3">
        <FormError>
          {error === "UNAUTHORIZED"
            ? t.rich("errors.UNAUTHORIZED", {
                link: (chunks) => (
                  <Link href="/login" target="_blank" rel="noopener" className="font-medium underline">
                    {chunks}
                  </Link>
                ),
              })
            : error && t(`errors.${error}`)}
        </FormError>
        {pendingReview ? (
          <p role="status" className="text-body-md text-ink-soft">
            {t("moderation.pendingReview")}{" "}
            <Link href="/profile" className="font-medium text-accent hover:underline">
              {t("moderation.profileLink")}
            </Link>
          </p>
        ) : (
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            {pending ? t("moderation.checking") : t("submit")}
          </Button>
        )}
      </div>
    </form>
  );
}

function TagsField({ initial = [] }: { initial?: Place[] }) {
  const t = useTranslations("PostEditor");
  const { query, places, error, changeQuery, reset } = usePlaceSearch();
  const [selected, setSelected] = useState<Place[]>(initial);

  const suggestions = places
    .filter((place) => !selected.some((tag) => tag.id === place.id))
    .map(({ id, label }) => ({ key: String(id), label }));

  function addTag({ key }: Suggestion) {
    const place = places.find((option) => String(option.id) === key);
    if (place) setSelected((current) => [...current, place]);
    reset();
  }

  return (
    <div className="flex flex-col gap-3">
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {selected.map((tag) => {
            return (
              <li key={tag.id}>
                <button
                  type="button"
                  title={tag.label}
                  onClick={() => setSelected((current) => current.filter(({ id }) => id !== tag.id))}
                  aria-label={t("tags.remove", { name: tag.label })}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 font-display text-label-md text-surface transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
                >
                  #{tag.name}
                  <Icon name="close" className="size-3.5" />
                </button>
                {/* Un champ « tags » par lieu, revalidé côté serveur. */}
                <input type="hidden" name="tags" value={tag.id} />
              </li>
            );
          })}
        </ul>
      )}
      <Autocomplete
        aria-label={t("tags.inputLabel")}
        value={query}
        onValueChange={changeQuery}
        suggestions={suggestions}
        onSelect={addTag}
        placeholder={t("tags.placeholder")}
        className={`h-11 ${FIELD_CLASS_NAME}`}
      />
      {error && <FormError>{t("placesError")}</FormError>}
    </div>
  );
}

function SectionTitle({ id, icon, children }: { id: string; icon: IconName; children: ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-2 font-display text-headline-sm text-ink">
      <Icon name={icon} className="size-5 text-ink-soft" />
      {children}
    </h2>
  );
}
