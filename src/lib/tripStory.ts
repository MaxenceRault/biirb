// Premier jet d'un récit à partir d'un voyage terminé (« Raconter mon voyage ») : programme vécu (carnet), moments forts
// du voyageur et mise en page choisie. Seulement des nœuds que l'API des récits accepte (paragraphes, gras, puces).
import type { StoryLayout } from "@/schemas/trip.schema";
import { tripDays } from "@/lib/tripDates";

type Category = "transport" | "lodging" | "activity" | "food";
type Node = { type: string; content?: Node[]; text?: string; marks?: { type: string }[] };

// Textes du premier jet de Biirbou (POST /trips/{id}/story/draft), placés dans la mise en page.
export type StoryWriting = { intro: string | null; days: Record<string, string>; highlights: Record<number, string>; conclusion: string | null };

export type StoryDraftInput = {
  startDate: string;
  endDate: string;
  items: { id: number; day: string; start_time: string; title: string; category: Category }[];
  journal: { skipped: number[]; added: { day: string; time: string; title: string; category: Category }[] } | null;
  story: { highlights: { itemId: number; rating: number; opinion: string }[]; message: string | null; layout: StoryLayout };
};

// Textes fixes de la mise en page (messages : PostEditor.editor.templates).
export type StoryDraftLabels = {
  day: (number: number) => string;
  dayText: string;
  highlightsTitle: string;
  highlight: string;
  practicalTitle: string;
  practical: string[];
};

const text = (value: string, bold = false): Node => ({ type: "text", text: value, ...(bold ? { marks: [{ type: "bold" }] } : {}) });
const paragraph = (...content: Node[]): Node => ({ type: "paragraph", content });
const bullets = (lines: Node[][]): Node => ({ type: "bulletList", content: lines.map((line) => ({ type: "listItem", content: [paragraph(...line)] })) });
const stars = (rating: number) => "★".repeat(rating) + "☆".repeat(5 - rating);

export function storyDraft(
  { startDate, endDate, items, journal, story }: StoryDraftInput,
  labels: StoryDraftLabels,
  writing: StoryWriting | null = null,
): Node[] {
  const skipped = new Set(journal?.skipped ?? []);
  const highlights = new Map(story.highlights.map((highlight) => [highlight.itemId, highlight]));
  const lived = [
    ...items.filter((item) => !skipped.has(item.id)).map((item) => ({ ...item, time: item.start_time, highlight: highlights.get(item.id) })),
    ...(journal?.added ?? []).map((entry) => ({ ...entry, id: null, start_time: entry.time, highlight: undefined })),
  ].filter((entry) => entry.category === "activity" || entry.category === "food");

  // Moment fort : en gras, sa note et l'avis du voyageur (ou le texte de Biirbou qui le reprend).
  const moment = (entry: (typeof lived)[number]): Node[] => {
    if (!entry.highlight) return [text(entry.title)];
    const comment = (entry.id !== null && writing?.highlights[entry.id]) || entry.highlight.opinion;
    return [text(entry.title, true), text(` ${stars(entry.highlight.rating)}${comment ? ` : ${comment}` : ""}`)];
  };

  const intro = writing?.intro ?? story.message;
  const nodes: Node[] = intro ? [paragraph(text(intro))] : [];
  const chosen = lived.filter((entry) => entry.highlight).sort((a, b) => b.highlight!.rating - a.highlight!.rating);
  const highlightSection = [
    paragraph(text(labels.highlightsTitle, true)),
    bullets(chosen.length > 0 ? chosen.map(moment) : [[text(labels.highlight)]]),
  ];

  switch (story.layout) {
    case "dayByDay":
      tripDays(startDate, endDate).forEach((day, index) => {
        const dayMoments = lived.filter((entry) => entry.day === day).sort((a, b) => a.time.localeCompare(b.time));
        nodes.push(paragraph(text(labels.day(index + 1), true)));
        if (writing?.days[day]) nodes.push(paragraph(text(writing.days[day])));
        nodes.push(dayMoments.length > 0 ? bullets(dayMoments.map(moment)) : paragraph(text(labels.dayText)));
      });
      break;
    case "highlights":
      nodes.push(...highlightSection);
      break;
    case "practical":
      nodes.push(...highlightSection, paragraph(text(labels.practicalTitle, true)), bullets(labels.practical.map((line) => [text(line)])));
      break;
  }
  if (writing?.conclusion) nodes.push(paragraph(text(writing.conclusion)));
  return nodes;
}
