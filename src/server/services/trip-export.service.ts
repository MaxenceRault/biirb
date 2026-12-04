import "server-only";
import { serverLocale } from "@/server/locale";
import { INTL_LOCALES } from "@/lib/locales";
import { Type } from "@google/genai";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { generateJson } from "@/server/infra/ai";
import { requireTripPass } from "@/server/services/trip-pass.service";
import { buildTripCalendar } from "@/server/tripCalendar";
import { CARNET_MAP_SIZE, renderTripPdf, type TripPdfCarnet, type TripPdfItem, type TripPdfPhoto } from "@/server/tripPdf";
import { findTripJournal, findTripStory } from "@/server/repositories/trip-journal.repository";
import { detectImage } from "@/server/images";
import { getCityMap } from "@/server/infra/mapTiles";
import { regionOf } from "@/server/pdfDrawings";
import { countryName } from "@/lib/country";
import { exportFileName } from "@/lib/fileName";
import { findDayAnecdotes, findTripItems, findTripTasks, saveDayAnecdotes, type TripItemRow, type TripRow, type TripTaskRow } from "@/server/repositories/trip.repository";
import { type TripItemCategory, type TripItemColor, type TripPdfTemplate } from "@/schemas/trip.schema";
import { endTime } from "@/lib/tripDates";
import { chargeAiCall, findTripFor, logAiError, planLock, TripError } from "@/server/services/trip.service";
import { destinationLabel, stepPlace, tripDayAreas, tripDestinations, type DayArea } from "@/server/services/trip-map.service";
import { ANECDOTE_SCHEMA, ANECDOTE_SYSTEM_PROMPT, inInterfaceLanguage } from "@/server/tripPrompts";
import { aiAnecdotesSchema, checkedAnecdotes, type TripAnecdote } from "@/server/services/trip-plan.service";
import { allTripDays, capitalize, utcDay } from "@/server/tripDays";

// Pass voyage : PDF généré par le serveur (le pass est vérifié ici, pas seulement dans l'interface).
export async function exportTripPdf(userId: string, tripId: number, template: TripPdfTemplate) {
  const { trip } = await findTripFor(userId, tripId, "viewer");
  await requireTripPass(tripId);
  const [items, tasks] = await Promise.all([findTripItems(tripId), findTripTasks(tripId)]);
  // Le modèle « tableau » n'a pas la place des anecdotes : pas d'appel à Biirbou pour lui.
  const anecdotes = template === "table" ? new Map<string, string>() : await pdfAnecdotes(userId, tripId, trip, items);
  const content = await tripPdfContent(trip, items, tasks, anecdotes, template);
  return { fileName: `${exportFileName(trip.title)}.pdf`, bytes: await renderTripPdf(content, template) };
}

// Carnet souvenir (pass voyage, après le voyage) : modèle « livret » de ce que le voyageur a vraiment fait (son carnet :
// activités pas faites retirées, ajouts hors programme) avec ses photos. Photos lues en mémoire le temps du rendu :
// jamais stockées ni loggées.
export async function exportTripSouvenir(userId: string, tripId: number, uploads: { file: File; day: string }[]) {
  const { trip } = await findTripFor(userId, tripId, "viewer");
  await requireTripPass(tripId);
  const [items, journal] = await Promise.all([findTripItems(tripId), findTripJournal(tripId, userId)]);
  if (!planLock(trip, items).frozen) throw new TripError("TRIP_NOT_OVER");

  const photos: { photo: TripPdfPhoto; day: string }[] = [];
  for (const { file, day } of uploads) {
    // Type lu dans les octets ; WebP refusé (pdf-lib n'intègre que JPEG et PNG, le navigateur envoie du JPEG).
    const type = (await detectImage(file))?.extension;
    if (type !== "jpg" && type !== "png") throw new TripError("UNSUPPORTED_FILE");
    photos.push({ photo: { bytes: new Uint8Array(await file.arrayBuffer()), type }, day });
  }

  const story = await findTripStory(tripId, userId);
  const skipped = new Set(journal?.skipped ?? []);
  // Souvenir de ce qui a été vécu : ni trajets ni nuits (déjà dans le parcours de la couverture), ni anecdotes.
  const lived = items.filter((item) => !skipped.has(item.id) && (item.category === "activity" || item.category === "food"));
  const content = await tripPdfContent(trip, lived, [], new Map(), "booklet");
  const [t, tPlanner] = await Promise.all([
    getTranslations({ locale: serverLocale(), namespace: "TripExport" }),
    getTranslations({ locale: serverLocale(), namespace: "Planner" }),
  ]);
  const days = allTripDays(trip.start_date, trip.end_date);
  const highlightOf = new Map((story?.highlights ?? []).map((highlight) => [highlight.itemId, highlight]));
  days.forEach((day, index) => {
    const entry = content.days.list[index];
    const dayItems = lived.filter((item) => item.day === day);
    entry.items.forEach((pdfItem, position) => {
      const highlight = highlightOf.get(dayItems[position]?.id);
      pdfItem.highlight = highlight ? { rating: highlight.rating, opinion: highlight.opinion } : null;
    });
  });
  for (const entry of journal?.added ?? []) {
    if (entry.category !== "activity" && entry.category !== "food") continue;
    const day = content.days.list[days.indexOf(entry.day)];
    if (!day) continue;
    day.items.push({
      time: entry.time,
      end: null,
      title: entry.title,
      category: tPlanner(`categories.${entry.category}`),
      color: CATEGORY_COLORS[entry.category],
      description: null,
      source: null,
      note: null,
      highlight: null,
    });
    day.items.sort((a, b) => a.time.localeCompare(b.time));
  }
  for (const day of content.days.list) day.empty = day.items.length === 0 ? t("souvenir.freeDay") : null;

  if (content.carnet) {
    const dayLabel = new Intl.DateTimeFormat(INTL_LOCALES[serverLocale()], { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    const top = lived
      .filter((item) => highlightOf.has(item.id))
      .map((item) => ({ item, highlight: highlightOf.get(item.id)! }))
      .sort((a, b) => b.highlight.rating - a.highlight.rating || a.item.day.localeCompare(b.item.day));
    const moments = content.days.list.reduce((count, day) => count + day.items.length, 0);
    const cities = new Set(content.carnet.chapters.map((chapter) => chapter.name)).size;
    content.carnet.label = t("souvenir.label");
    content.carnet.subtitle = [
      new Intl.DateTimeFormat(INTL_LOCALES[serverLocale()], { dateStyle: "long", timeZone: "UTC" }).formatRange(utcDay(trip.start_date), utcDay(trip.end_date)),
      t("souvenir.stats", { days: days.length, cities, moments }),
    ].join(" · ");
    content.carnet.souvenir = {
      preface: story?.message ? { title: t("souvenir.prefaceTitle"), text: story.message } : null,
      top:
        top.length > 0
          ? {
              title: t("souvenir.topTitle"),
              items: top.map(({ item, highlight }) => ({
                title: item.title,
                day: capitalize(dayLabel.format(utcDay(item.day))),
                rating: highlight.rating,
                opinion: highlight.opinion,
              })),
            }
          : null,
      momentsTitle: t("souvenir.momentsTitle"),
    };
    content.carnet.photos = {
      days: days.map((day) => photos.filter((entry) => entry.day === day).map((entry) => entry.photo)),
      memories: photos.filter((entry) => !days.includes(entry.day)).map((entry) => entry.photo),
    };
  }
  return { fileName: `${exportFileName(trip.title)}-souvenir.pdf`, bytes: await renderTripPdf(content, "booklet") };
}

// Pass voyage : calendrier .ics des activités.
export async function exportTripCalendar(userId: string, tripId: number) {
  const { trip } = await findTripFor(userId, tripId, "viewer");
  await requireTripPass(tripId);
  const items = await findTripItems(tripId);
  const content = buildTripCalendar({
    tripId: trip.id,
    name: trip.title,
    location: tripDestinations(trip).map(destinationLabel).join(" · "),
    events: items.map((item) => ({
      id: item.id,
      day: item.day,
      startTime: item.start_time,
      durationMinutes: item.duration_minutes,
      title: item.title,
      description: item.description,
    })),
  });
  return { fileName: `${exportFileName(trip.title)}.ics`, content };
}

// Couleur d'une case sans choix explicite (même règle que src/components/TripTableView.tsx).
const CATEGORY_COLORS: Record<TripItemCategory, TripItemColor> = { transport: "sky", lodging: "lavender", activity: "mint", food: "sun" };

// Anecdotes du PDF : celles écrites avec le planning, sauf si le jour a changé depuis (activité citée retirée ou
// renommée, autre ville du jour). Manquantes ou périmées : réécrites en un seul appel ; en cas d'échec ou de quota
// épuisé, le PDF sort sans elles (jamais bloquant).
async function pdfAnecdotes(userId: string, tripId: number, trip: TripRow, items: TripItemRow[]) {
  const stored = await findDayAnecdotes(tripId);
  const titleOf = new Map(items.map((item) => [item.id, item.title]));
  const placeOf = new Map(trip.days.map((entry) => [entry.day, entry.place_id]));
  const current = stored.filter((anecdote) => {
    const itemGone = anecdote.item_title !== null && (anecdote.item_id === null || titleOf.get(anecdote.item_id) !== anecdote.item_title);
    const cityChanged = anecdote.place_id !== null && placeOf.has(anecdote.day) && placeOf.get(anecdote.day) !== anecdote.place_id;
    return !itemGone && !cityChanged;
  });
  const result = new Map(current.map((anecdote) => [anecdote.day, anecdote.text]));
  const missing = allTripDays(trip.start_date, trip.end_date).filter((day) => !result.has(day));
  if (missing.length === 0) return result;
  try {
    await chargeAiCall(userId, tripId);
    const written = await generateAnecdotes(trip, items, missing);
    await saveDayAnecdotes(tripId, written);
    for (const anecdote of written) result.set(anecdote.day, anecdote.text);
  } catch (error) {
    if (!(error instanceof TripError)) logAiError(error);
  }
  return result;
}

async function generateAnecdotes(trip: TripRow, items: TripItemRow[], days: string[]): Promise<TripAnecdote[]> {
  const areaOf = tripDayAreas(trip, items);
  const fallback = stepPlace(tripDestinations(trip)[0])?.name ?? countryName(trip.destination_country_code, serverLocale());
  const lines = days.map((day) => {
    const area = areaOf(day);
    const titles = items.filter((item) => item.day === day).map((item) => item.title);
    return JSON.stringify({ jour: day, ville: area?.name ?? (area ? countryName(area.country, "fr") : fallback), activites: titles });
  });
  const raw = await generateJson({
    system: inInterfaceLanguage(ANECDOTE_SYSTEM_PROMPT),
    prompt: `<jours>\n${lines.join("\n")}\n</jours>\n\nÉcris l'anecdote de chacun de ces jours.`,
    schema: { type: Type.OBJECT, required: ["anecdotes"], properties: { anecdotes: { type: Type.ARRAY, items: ANECDOTE_SCHEMA } } },
    thinking: "low",
    timeoutMs: ANECDOTE_TIMEOUT_MS,
  });
  const parsed = z.object({ anecdotes: aiAnecdotesSchema }).safeParse(raw);
  if (!parsed.success) throw new Error("Anecdotes hors format");
  const wanted = new Set(days);
  return checkedAnecdotes(parsed.data.anecdotes, trip.start_date, trip.end_date).filter((anecdote) => wanted.has(anecdote.day));
}

const ANECDOTE_TIMEOUT_MS = 45_000;

// Au-delà, les chapitres suivants sortent sans carte (un grand dessin à la place) : le PDF reste rapide et léger.
const CARNET_MAX_MAPS = 10;

type Chapter = { area: DayArea | null; days: number[] };

// Chapitres du carnet : jours consécutifs dans la même ville. Une journée seule entre deux séjours dans la même ville
// est une excursion : elle reste dans ce chapitre.
function carnetChapters(trip: TripRow, items: TripItemRow[], days: string[]): Chapter[] {
  const areaOf = tripDayAreas(trip, items);
  const key = (area: DayArea | null) => (area ? `${area.name ?? ""}|${area.country}` : "");
  const chapters: Chapter[] = [];
  days.forEach((day, index) => {
    const area = areaOf(day);
    const last = chapters.at(-1);
    if (last && key(last.area) === key(area)) last.days.push(index);
    else chapters.push({ area, days: [index] });
  });
  for (let index = 1; index < chapters.length - 1; index++) {
    const [before, middle, after] = [chapters[index - 1], chapters[index], chapters[index + 1]];
    if (middle.days.length === 1 && key(before.area) === key(after.area)) {
      before.days.push(...middle.days, ...after.days);
      chapters.splice(index, 2);
      index--;
    }
  }
  return chapters;
}

async function tripCarnet(trip: TripRow, items: TripItemRow[], days: string[], subtitle: string): Promise<TripPdfCarnet> {
  const t = await getTranslations({ locale: serverLocale(), namespace: "TripExport" });
  const range = new Intl.DateTimeFormat(INTL_LOCALES[serverLocale()], { day: "numeric", month: "long", timeZone: "UTC" });
  const chapters = carnetChapters(trip, items, days);
  const areaOf = tripDayAreas(trip, items);
  const nameOf = (area: DayArea | null) => area?.name ?? countryName(area?.country ?? trip.destination_country_code, serverLocale());
  const maps = await Promise.all(
    chapters.map((chapter, index) =>
      chapter.area && index < CARNET_MAX_MAPS ? getCityMap(chapter.area, CARNET_MAP_SIZE.width, CARNET_MAP_SIZE.height) : null,
    ),
  );
  return {
    label: t("carnet"),
    subtitle,
    region: regionOf(chapters[0]?.area?.country ?? trip.destination_country_code),
    chapters: chapters.map((chapter, index) => ({
      label: t("chapter", { number: index + 1 }),
      name: nameOf(chapter.area),
      dates: t("chapterDates", {
        range: range.formatRange(utcDay(days[chapter.days[0]]), utcDay(days[chapter.days.at(-1) ?? chapter.days[0]])),
        count: chapter.days.length,
      }),
      region: regionOf(chapter.area?.country ?? trip.destination_country_code),
      map: maps[index],
      days: [...chapter.days].sort((a, b) => a - b),
    })),
    mapCredit: t("mapCredit"),
    dayPlaces: days.map((day) => areaOf(day)?.name ?? null),
    memories: { title: t("memories"), photo: t("photo") },
    photos: null,
    souvenir: null,
  };
}

async function tripPdfContent(trip: TripRow, items: TripItemRow[], tasks: TripTaskRow[], anecdotes: Map<string, string>, template: TripPdfTemplate) {
  const [t, tPlanner] = await Promise.all([
    getTranslations({ locale: serverLocale(), namespace: "TripExport" }),
    getTranslations({ locale: serverLocale(), namespace: "Planner" }),
  ]);
  const longDate = new Intl.DateTimeFormat(INTL_LOCALES[serverLocale()], { dateStyle: "long", timeZone: "UTC" });
  const dayDate = new Intl.DateTimeFormat(INTL_LOCALES[serverLocale()], { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const shortDate = new Intl.DateTimeFormat(INTL_LOCALES[serverLocale()], { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const today = new Intl.DateTimeFormat(INTL_LOCALES[serverLocale()], { dateStyle: "long", timeZone: "Europe/Paris" });
  const euros = (amount: number) => t("euros", { amount });

  const days = allTripDays(trip.start_date, trip.end_date);
  const stops = tripDestinations(trip);
  const destination =
    stops.length === 1 ? destinationLabel(stops[0]) : stops.map((place) => stepPlace(place)?.name ?? countryName(place.country_code, serverLocale())).join(" · ");
  const total = trip.budget_lodging + trip.budget_transit + trip.budget_dining + trip.budget_activities;

  const when = [longDate.formatRange(utcDay(trip.start_date), utcDay(trip.end_date)), t("days", { count: days.length }), trip.archetype.label];

  return {
    title: trip.title,
    subtitle: [destination, ...when].join(" · "),
    header: { documentTitle: t("documentTitle"), exportedOn: t("exportedOn", { date: today.format(new Date()) }) },
    anecdoteTitle: t("anecdote"),
    note: trip.season_note ? { title: tPlanner("trip.seasonTitle"), text: trip.season_note } : null,
    budget: {
      title: tPlanner("budget.title"),
      rows: [
        [tPlanner("budget.lodging"), euros(trip.budget_lodging)],
        [tPlanner("budget.transit"), euros(trip.budget_transit)],
        [tPlanner("budget.dining"), euros(trip.budget_dining)],
        [tPlanner("budget.activities"), euros(trip.budget_activities)],
      ] as [string, string][],
      total: [t("total"), trip.budget_target === null ? euros(total) : `${euros(total)} / ${euros(trip.budget_target)}`] as [string, string],
    },
    days: {
      title: tPlanner("days.title"),
      list: days.map((day, index) => {
        const dayItems = items.filter((item) => item.day === day);
        return {
          heading: tPlanner("days.heading", { number: index + 1, date: dayDate.format(utcDay(day)) }),
          label: tPlanner("days.label", { number: index + 1 }),
          date: capitalize(shortDate.format(utcDay(day))),
          fullDate: capitalize(dayDate.format(utcDay(day))),
          empty: dayItems.length === 0 ? tPlanner("days.empty") : null,
          anecdote: anecdotes.get(day) ?? null,
          items: dayItems.map((item) => ({
            time: item.start_time,
            end: endTime(item.start_time, item.duration_minutes),
            title: item.title,
            category: tPlanner(`categories.${item.category}`),
            color: item.color ?? CATEGORY_COLORS[item.category],
            description: item.description,
            source: item.source_post ? `${tPlanner("item.source")} ${item.source_post.title}` : null,
            // Le tableau n'a pas la place des notes.
            note: template === "table" ? null : item.note,
            highlight: null as TripPdfItem["highlight"],
          })),
        };
      }),
    },
    tasks: tasks.length > 0 ? { title: tPlanner("tasks.title"), list: tasks } : null,
    notepad: template === "classic" && trip.notes ? { title: tPlanner("notes.tripTitle"), text: trip.notes } : null,
    noteLabel: t("note"),
    notesTitle: t("notes"),
    carnet: template === "booklet" ? await tripCarnet(trip, items, days, when.join(" · ")) : null,
    pageLabel: (page: number, count: number) => t("page", { page, total: count }),
  };
}
