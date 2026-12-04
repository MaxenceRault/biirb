import "server-only";
import { clip, endPath, LineCapStyle, PDFDocument, popGraphicsState, pushGraphicsState, rectangle, rgb, StandardFonts, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import type { TripItemColor, TripPdfTemplate } from "@/schemas/trip.schema";
import type { CityMap } from "@/server/infra/mapTiles";
import { drawingFor, type Drawing, type DrawingRegion } from "@/server/pdfDrawings";

export type TripPdfItem = {
  time: string;
  // Heure de fin estimée (début + durée) ; null : durée inconnue.
  end: string | null;
  title: string;
  category: string;
  // Couleur de la case (choisie, ou celle de la catégorie).
  color: TripItemColor;
  description: string | null;
  source: string | null;
  // Note des voyageurs (rendez-vous, lien…) ; null : aucune.
  note: string | null;
  // Carnet souvenir : moment fort choisi par le voyageur (note de 1 à 5 et son avis).
  highlight?: { rating: number; opinion: string } | null;
};

// Photo du carnet souvenir, envoyée par le voyageur et seulement gardée en mémoire le temps du rendu (jamais stockée).
export type TripPdfPhoto = { bytes: Uint8Array; type: "jpg" | "png" };

// Carnet (modèle « livret ») : chapitres par ville, cartes et dessins, sans budget ni checklist.
export type TripPdfCarnet = {
  label: string;
  // Sans les étapes : le parcours de la couverture les montre déjà, dans l'ordre du voyage.
  subtitle: string;
  region: DrawingRegion;
  chapters: {
    label: string;
    name: string;
    dates: string;
    region: DrawingRegion;
    // null : carte indisponible, un grand dessin la remplace.
    map: CityMap | null;
    // Rangs (dans days.list) des jours du chapitre.
    days: number[];
  }[];
  mapCredit: string;
  // Ville de chaque jour (en-tête des pages de jour), même ordre que days.list.
  dayPlaces: (string | null)[];
  memories: { title: string; photo: string };
  // Carnet souvenir : photos de chaque jour (même ordre que days.list) et photos sans jour (page Souvenirs).
  photos: { days: TripPdfPhoto[][]; memories: TripPdfPhoto[] } | null;
  // Carnet souvenir (après le voyage) : ce qui a été vécu, sans horaires ni anecdotes ; null : carnet du planning.
  souvenir: {
    // Message du voyageur (« Raconter mon voyage ») en préface.
    preface: { title: string; text: string } | null;
    // Ses moments forts, du mieux noté au moins bien.
    top: { title: string; items: { title: string; day: string; rating: number; opinion: string }[] } | null;
    momentsTitle: string;
  } | null;
};

// Tailles du cadre de la carte d'un chapitre (A5), aussi utilisées pour demander les tuiles.
export const CARNET_MAP_SIZE = { width: 347.53, height: 340 };

// Textes déjà traduits et formatés par le service : ce fichier ne fait que la mise en page.
export type TripPdfContent = {
  title: string;
  subtitle: string;
  header: { documentTitle: string; exportedOn: string };
  // « Le saviez-vous ? » : titre de l'anecdote du jour.
  anecdoteTitle: string;
  note: { title: string; text: string } | null;
  budget: { title: string; rows: [string, string][]; total: [string, string] };
  days: {
    title: string;
    list: {
      heading: string;
      // Tableau : « Jour 3 » et « Mer. 5 nov. » ; livret : « Mercredi 5 novembre ».
      label: string;
      date: string;
      fullDate: string;
      empty: string | null;
      items: TripPdfItem[];
      // Anecdote du jour écrite par Biirbou (null : aucune).
      anecdote: string | null;
    }[];
  };
  tasks: { title: string; list: { label: string; detail: string | null; done: boolean }[] } | null;
  // Bloc-notes du voyage (modèle classique seulement) ; null : vide.
  notepad: { title: string; text: string } | null;
  noteLabel: string;
  notesTitle: string;
  // Modèle « livret » uniquement.
  carnet: TripPdfCarnet | null;
  // « Biirb · Page 2/5 » : seule mention de Biirb dans le document.
  pageLabel: (page: number, total: number) => string;
};

type PageSize = { width: number; height: number; margin: number };

// En points.
const A4_PORTRAIT: PageSize = { width: 595.28, height: 841.89, margin: 50 };
const A4_LANDSCAPE: PageSize = { width: 841.89, height: 595.28, margin: 36 };
const A5_PORTRAIT: PageSize = { width: 419.53, height: 595.28, margin: 36 };
const FOOTER_SPACE = 30;
const hex = (value: string) => rgb(parseInt(value.slice(1, 3), 16) / 255, parseInt(value.slice(3, 5), 16) / 255, parseInt(value.slice(5, 7), 16) / 255);
// Tokens de src/app/globals.css (ink, ink-soft, accent, line, surface-muted, cell-*).
const COLORS = {
  ink: hex("#1a202c"),
  inkSoft: hex("#37474f"),
  accent: hex("#ff5a5f"),
  line: rgb(0.88, 0.89, 0.9),
  muted: hex("#f3f4f5"),
  white: rgb(1, 1, 1),
  // Carnet : papier, eau et verdure des cartes, routes.
  paper: hex("#fbf7f0"),
  land: hex("#f4eee3"),
  water: hex("#cfe0ea"),
  green: hex("#dfe8d3"),
};
const CELL: Record<TripItemColor, { fill: RGB; strong: RGB }> = {
  coral: { fill: hex("#ffe1dc"), strong: hex("#e5484d") },
  sky: { fill: hex("#dcecfb"), strong: hex("#3b82c4") },
  mint: { fill: hex("#dcf3e6"), strong: hex("#2f9e66") },
  sun: { fill: hex("#fff1c7"), strong: hex("#c98f00") },
  lavender: { fill: hex("#ebe3fb"), strong: hex("#8a63d2") },
  sand: { fill: hex("#f1e9dc"), strong: hex("#a07a4a") },
  rose: { fill: hex("#fbe0ec"), strong: hex("#d6487e") },
  slate: { fill: hex("#e3e8ec"), strong: hex("#5f7380") },
};
const TIME_COLUMN = 48;

export async function renderTripPdf(content: TripPdfContent, template: TripPdfTemplate): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(content.title);
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
  };

  const writer =
    template === "table"
      ? renderTable(new PageWriter(pdf, fonts, A4_LANDSCAPE), content)
      : template === "booklet" && content.carnet
        ? await renderCarnet(new PageWriter(pdf, fonts, A5_PORTRAIT, COLORS.paper), content, content.carnet)
        : renderClassic(new PageWriter(pdf, fonts, A4_PORTRAIT), content);
  writer.footers(content.pageLabel);
  return pdf.save();
}

// Modèle « classique » : budget puis planning complet, à la suite.
function renderClassic(writer: PageWriter, content: TripPdfContent) {
  writer.header(content.header);
  writer.text(content.title, { size: 22, font: "bold", gapAfter: 6 });
  writer.text(content.subtitle, { size: 10.5, color: COLORS.inkSoft, gapAfter: 14 });
  writeNote(writer, content);
  writeBudget(writer, content);

  writer.sectionTitle(content.days.title);
  for (const day of content.days.list) {
    // Un titre de jour n'est jamais seul en bas de page.
    writer.ensure(48);
    writer.text(day.heading, { size: 11.5, font: "bold", color: COLORS.accent, gapAfter: 4 });
    if (day.empty) writer.text(day.empty, { size: 9.5, color: COLORS.inkSoft, gapAfter: 8 });
    for (const item of day.items) writer.item(item, { noteLabel: content.noteLabel });
    if (day.anecdote) writer.anecdote(content.anecdoteTitle, day.anecdote);
    writer.space(8);
  }
  writeTasks(writer, content);
  if (content.notepad) {
    writer.space(10);
    writer.sectionTitle(content.notepad.title);
    writer.text(content.notepad.text, { size: 9.5, color: COLORS.inkSoft });
  }
  return writer;
}

// Modèle « livret » (A5) : un carnet à garder. Couverture dessinée, puis un chapitre par ville (carte sans nom en
// ouverture), une page par jour avec ses notes et des lignes pour écrire, et une page souvenirs. Ni budget ni checklist.
async function renderCarnet(writer: PageWriter, content: TripPdfContent, carnet: TripPdfCarnet) {
  carnetCover(writer, content, carnet);
  if (carnet.souvenir) souvenirOpening(writer, carnet, carnet.souvenir);
  for (const [chapterIndex, chapter] of carnet.chapters.entries()) {
    writer.newPage();
    carnetChapter(writer, carnet, chapter, chapterIndex);
    for (const dayIndex of chapter.days) {
      const day = content.days.list[dayIndex];
      writer.newPage();
      writer.drawing(drawingFor(chapter.region, dayIndex + 1), writer.left + writer.contentWidth - 50, writer.y + 6, 52, 0.9);
      const place = carnet.dayPlaces[dayIndex];
      writer.text([day.label, place].filter(Boolean).join(" · ").toUpperCase(), { size: 9, font: "bold", color: COLORS.accent, gapAfter: 3 });
      writer.text(day.fullDate, { size: 19, font: "bold", gapAfter: 14, width: writer.contentWidth - 62 });
      if (day.empty) writer.text(day.empty, { size: 9.5, color: COLORS.inkSoft, gapAfter: 8 });
      if (carnet.souvenir) {
        if (day.items.length > 0) writer.text(carnet.souvenir.momentsTitle, { size: 9, font: "bold", color: COLORS.inkSoft, gapAfter: 6 });
        for (const item of day.items) writer.moment(item);
      } else {
        for (const item of day.items) writer.item(item, { colored: true, noteLabel: content.noteLabel });
        if (day.anecdote) writer.anecdote(content.anecdoteTitle, day.anecdote);
      }
      const photos = carnet.photos?.days[dayIndex] ?? [];
      for (const photo of photos) await writer.photo(photo, 230);
      // Carnet souvenir : les photos remplacent les lignes pour écrire.
      if (photos.length === 0) writer.notes(content.notesTitle);
    }
  }
  await carnetMemories(writer, carnet);
  return writer;
}

function carnetCover(writer: PageWriter, content: TripPdfContent, carnet: TripPdfCarnet) {
  const { width, margin } = writer.pageSize;
  const top = writer.y;
  // Grand dessin au centre, trois petits autour, comme des tampons collés.
  writer.drawing(drawingFor(carnet.region, 0), width / 2 - 95, top - 40, 190, 1.5);
  writer.drawing(drawingFor(carnet.region, 1), writer.left - 6, top - 4, 74, 1);
  writer.drawing(drawingFor(carnet.region, 2), width - writer.left - 66, top - 150, 74, 1);
  writer.drawing(drawingFor(carnet.region, 3), writer.left + 8, top - 196, 60, 1);

  // Titre et parcours en bas de la page, placés d'après leur hauteur réelle : la couverture tient toujours sur une page.
  const stops = carnet.chapters.map((chapter) => chapter.name);
  const rows = routeRows(stops);
  const lines = (text: string, size: number, font: "regular" | "bold") => writer.wrap(text, size, font, writer.contentWidth).length * size * 1.4;
  const height =
    lines(carnet.label, 9.5, "bold") + 6 + lines(content.title, 26, "bold") + 8 + lines(carnet.subtitle, 10, "regular") + 22 + rows.length * ROUTE_ROW;
  writer.y = Math.min(top - 230, margin + FOOTER_SPACE + height);
  writer.text(carnet.label.toUpperCase(), { size: 9.5, font: "bold", color: COLORS.accent, gapAfter: 6 });
  writer.text(content.title, { size: 26, font: "bold", gapAfter: 8 });
  writer.text(carnet.subtitle, { size: 10, color: COLORS.inkSoft, gapAfter: 22 });
  carnetRoute(writer, rows);
}

// Carnet souvenir : préface (message du voyageur) et « Mon top » de ses moments forts, avant le premier chapitre.
function souvenirOpening(writer: PageWriter, carnet: TripPdfCarnet, souvenir: NonNullable<TripPdfCarnet["souvenir"]>) {
  if (!souvenir.preface && !souvenir.top) return;
  writer.newPage();
  writer.drawing(drawingFor(carnet.region, 4), writer.left + writer.contentWidth - 50, writer.y + 6, 52, 0.9);
  if (souvenir.preface) {
    writer.text(souvenir.preface.title.toUpperCase(), { size: 9, font: "bold", color: COLORS.accent, gapAfter: 10, width: writer.contentWidth - 62 });
    writer.text(`« ${souvenir.preface.text} »`, { size: 13, font: "italic", gapAfter: 26, width: writer.contentWidth - 62 });
  }
  if (souvenir.top) {
    writer.text(souvenir.top.title, { size: 22, font: "bold", gapAfter: 14 });
    souvenir.top.items.forEach((entry, index) => writer.ranked(index + 1, entry));
  }
}

const ROUTE_ROW = 38;
const ROUTE_MAX_PER_ROW = 6;

// Étapes réparties en lignes égales (6 au plus par ligne) : jamais une étape seule sur la dernière ligne.
function routeRows(stops: string[]) {
  const count = Math.max(1, Math.ceil(stops.length / ROUTE_MAX_PER_ROW));
  const perRow = Math.ceil(stops.length / count);
  return Array.from({ length: count }, (_, index) => stops.slice(index * perRow, (index + 1) * perRow)).filter((row) => row.length > 0);
}

// Parcours en pointillés : une étape par chapitre, sans jamais changer de page (hauteur réservée par carnetCover).
function carnetRoute(writer: PageWriter, rows: string[][]) {
  const perRow = Math.max(2, ...rows.map((row) => row.length));
  const step = writer.contentWidth / perRow;
  for (const row of rows) {
    const y = writer.y - 8;
    const xs = row.map((_, index) => writer.left + step * index + step / 2);
    if (row.length > 1) writer.dashedLine(xs[0], y, xs[xs.length - 1], y);
    xs.forEach((x, index) => {
      writer.dot(x, y, 3.2);
      writer.drawCentered(writer.wrap(row[index], 8, "bold", step - 6)[0], x, y - 16, { size: 8, font: "bold" });
    });
    writer.y -= ROUTE_ROW;
  }
}

function carnetChapter(writer: PageWriter, carnet: TripPdfCarnet, chapter: TripPdfCarnet["chapters"][number], index: number) {
  writer.text(chapter.label.toUpperCase(), { size: 9.5, font: "bold", color: COLORS.accent, gapAfter: 4 });
  writer.text(chapter.name, { size: 26, font: "bold", gapAfter: 4 });
  writer.text(chapter.dates, { size: 10, color: COLORS.inkSoft, gapAfter: 16 });

  const { width, height } = CARNET_MAP_SIZE;
  const top = writer.y;
  if (chapter.map) {
    writer.map(chapter.map, writer.left, top, width, height);
    writer.drawAt(carnet.mapCredit, writer.left, top - height - 10, { size: 6.5, color: COLORS.inkSoft });
  } else {
    writer.rect(writer.left, top - height, width, height, COLORS.land);
    writer.drawing(drawingFor(chapter.region, index), writer.left + width / 2 - 90, top - height / 2 + 90, 180, 1.3);
  }
  // Petit dessin posé sur le coin de la carte, comme un tampon.
  writer.drawing(drawingFor(chapter.region, index + 2), writer.left + width - 60, top - height + 40, 74, 1.1, COLORS.paper);
  writer.space(height + 20);
}

async function carnetMemories(writer: PageWriter, carnet: TripPdfCarnet) {
  writer.newPage();
  writer.drawing(drawingFor(carnet.region, 1), writer.left + writer.contentWidth - 46, writer.y + 10, 46, 0.9);
  writer.text(carnet.memories.title, { size: 22, font: "bold", gapAfter: 22 });
  const photos = carnet.photos?.memories ?? [];
  if (photos.length > 0) {
    for (const photo of photos) await writer.photo(photo, 240);
    return;
  }
  const frame = 200;
  writer.frame(writer.left, writer.y - frame, writer.contentWidth, frame);
  writer.drawCentered(carnet.memories.photo, writer.left + writer.contentWidth / 2, writer.y - frame / 2, { size: 9, font: "italic", color: COLORS.inkSoft });
  writer.space(frame + 6);
  writer.notes("");
}

// Modèle « tableau » (A4 paysage) : jours en colonnes (7 par page), heures en lignes, cases colorées.
function renderTable(writer: PageWriter, content: TripPdfContent) {
  const DAYS_PER_PAGE = 7;
  const HOUR_COLUMN = 40;
  const hourOf = (item: TripPdfItem) => Number(item.time.slice(0, 2));
  const allItems = content.days.list.flatMap((day) => day.items);
  const first = Math.min(7, ...allItems.map(hourOf));
  const last = Math.max(21, ...allItems.map(hourOf));
  const hours = Array.from({ length: last - first + 1 }, (_, index) => first + index);

  for (let start = 0; start < content.days.list.length; start += DAYS_PER_PAGE) {
    const days = content.days.list.slice(start, start + DAYS_PER_PAGE);
    if (start > 0) writer.newPage();
    const columnWidth = (writer.contentWidth - HOUR_COLUMN) / DAYS_PER_PAGE;
    const columnX = (index: number) => writer.left + HOUR_COLUMN + index * columnWidth;

    const drawHeader = () => {
      writer.text(content.title, { size: 15, font: "bold", gapAfter: 2 });
      writer.text(content.subtitle, { size: 8.5, color: COLORS.inkSoft, gapAfter: 8 });
      const height = 26;
      writer.rect(writer.left, writer.y - height, writer.contentWidth, height, COLORS.muted);
      days.forEach((day, index) => {
        writer.drawAt(day.label, columnX(index) + 5, writer.y - 11, { size: 8.5, font: "bold" });
        writer.drawAt(day.date, columnX(index) + 5, writer.y - 21, { size: 7.5, color: COLORS.inkSoft });
      });
      writer.space(height);
    };
    drawHeader();

    for (const hour of hours) {
      const cells = days.map((day) => day.items.filter((item) => hourOf(item) === hour));
      const boxes = cells.map((items) => items.map((item) => writer.wrap(item.title, 7.5, "bold", columnWidth - 14)));
      const boxHeight = (lines: string[]) => 10 + lines.length * 9 + 4;
      const rowHeight = Math.max(20, ...boxes.map((cell) => cell.reduce((sum, lines) => sum + boxHeight(lines) + 2, 2)));
      if (!writer.fits(rowHeight)) {
        writer.newPage();
        drawHeader();
      }

      const top = writer.y;
      writer.hline(writer.left, writer.left + writer.contentWidth, top);
      writer.drawAt(`${String(hour).padStart(2, "0")}:00`, writer.left + 4, top - 10, { size: 7.5, color: COLORS.inkSoft });
      cells.forEach((items, index) => {
        let y = top - 2;
        items.forEach((item, itemIndex) => {
          const lines = boxes[index][itemIndex];
          const height = boxHeight(lines);
          const x = columnX(index) + 2;
          writer.rect(x, y - height, columnWidth - 4, height, CELL[item.color].fill);
          writer.rect(x, y - height, 2.5, height, CELL[item.color].strong);
          writer.drawAt(item.time, x + 6, y - 9, { size: 6.5, color: COLORS.inkSoft });
          lines.forEach((line, lineIndex) => writer.drawAt(line, x + 6, y - 18 - lineIndex * 9, { size: 7.5, font: "bold" }));
          y -= height + 2;
        });
      });
      for (let index = 0; index <= days.length; index++) {
        writer.vline(columnX(index), top, top - rowHeight);
      }
      writer.space(rowHeight);
    }
    writer.hline(writer.left, writer.left + writer.contentWidth, writer.y);
  }
  return writer;
}

function writeNote(writer: PageWriter, content: TripPdfContent) {
  if (!content.note) return;
  writer.box(`${content.note.title} : ${content.note.text}`, { size: 9.5 });
  writer.space(14);
}

function writeBudget(writer: PageWriter, content: TripPdfContent) {
  writer.sectionTitle(content.budget.title);
  for (const [label, amount] of content.budget.rows) writer.row(label, amount);
  writer.row(content.budget.total[0], content.budget.total[1], { bold: true, line: false });
  writer.space(16);
}

function writeTasks(writer: PageWriter, content: TripPdfContent) {
  if (!content.tasks) return;
  writer.space(6);
  writer.sectionTitle(content.tasks.title);
  for (const task of content.tasks.list) {
    const detail = task.detail ? ` — ${task.detail}` : "";
    writer.text(`${task.done ? "[x]" : "[ ]"}  ${task.label}${detail}`, { size: 9.5, gapAfter: 3 });
  }
}

type Fonts = { regular: PDFFont; bold: PDFFont; italic: PDFFont };
// Étoile dans un carré de 10 (coordonnées SVG, y vers le bas).
const STAR_PATH = "M5 0 L6.2 3.6 L10 3.6 L6.9 5.8 L8.1 9.5 L5 7.2 L1.9 9.5 L3.1 5.8 L0 3.6 L3.8 3.6 Z";

type TextOptions = { size: number; font?: keyof Fonts; color?: RGB; gapAfter?: number; indent?: number; width?: number };

class PageWriter {
  private page: PDFPage;
  y: number;
  private readonly pdf: PDFDocument;
  private readonly fonts: Fonts;
  private readonly size: PageSize;
  private readonly charsets: Record<keyof Fonts, Set<number>>;

  private readonly background: RGB | null;

  // background : couleur de fond de chaque page (papier du carnet).
  constructor(pdf: PDFDocument, fonts: Fonts, size: PageSize, background: RGB | null = null) {
    this.pdf = pdf;
    this.fonts = fonts;
    this.size = size;
    this.background = background;
    this.page = this.addPage();
    this.y = size.height - size.margin;
    this.charsets = {
      regular: new Set(fonts.regular.getCharacterSet()),
      bold: new Set(fonts.bold.getCharacterSet()),
      italic: new Set(fonts.italic.getCharacterSet()),
    };
  }

  get left() {
    return this.size.margin;
  }

  get pageSize() {
    return this.size;
  }

  private addPage() {
    const page = this.pdf.addPage([this.size.width, this.size.height]);
    if (this.background) page.drawRectangle({ x: 0, y: 0, width: this.size.width, height: this.size.height, color: this.background });
    return page;
  }

  // Dessin de la banque (carré de size points, coin haut gauche en x, y). background : pastille sous le dessin (tampon).
  drawing(drawing: Drawing, x: number, y: number, size: number, stroke = 1, background: RGB | null = null) {
    const scale = size / 100;
    if (background) {
      this.page.drawCircle({ x: x + size / 2, y: y - size / 2, size: size * 0.56, color: background, borderColor: COLORS.ink, borderWidth: 0.8 });
    }
    for (const part of drawing) {
      const color = part.tone === "accent" ? COLORS.accent : COLORS.ink;
      this.page.drawSvgPath(part.d, {
        x,
        y,
        scale,
        ...(part.fill
          ? { color, opacity: 0.28 }
          : { borderColor: color, borderWidth: stroke / scale, borderLineCap: LineCapStyle.Round }),
      });
    }
  }

  // Carte d'une ville sans aucun nom, découpée au cadre (coin haut gauche en x, top).
  map(map: CityMap, x: number, top: number, width: number, height: number) {
    this.page.pushOperators(pushGraphicsState(), rectangle(x, top - height, width, height), clip(), endPath());
    this.rect(x, top - height, width, height, COLORS.land);
    const fill = (paths: string[], color: RGB) => paths.forEach((d) => this.page.drawSvgPath(d, { x, y: top, color }));
    const stroke = (paths: string[], width: number, opacity = 1, dash?: number[]) =>
      paths.forEach((d) =>
        this.page.drawSvgPath(d, { x, y: top, borderColor: COLORS.ink, borderWidth: width, borderOpacity: opacity, borderLineCap: LineCapStyle.Round, borderDashArray: dash }),
      );
    fill(map.green, COLORS.green);
    fill(map.water, COLORS.water);
    map.waterways.forEach((d) => this.page.drawSvgPath(d, { x, y: top, borderColor: COLORS.water, borderWidth: 1.6, borderLineCap: LineCapStyle.Round }));
    stroke(map.minorRoads, 0.2, 0.3);
    stroke(map.rails, 0.45, 0.5, [2, 2]);
    stroke(map.roads, 0.5, 0.6);
    stroke(map.majorRoads, 0.95, 0.8);
    this.page.pushOperators(popGraphicsState());
    this.frame(x, top - height, width, height);
  }

  // Cadre fin à l'encre (carte, emplacement d'une photo).
  // Photo à la largeur du texte (hauteur au plus maxHeight, proportions gardées), sur une nouvelle page si besoin.
  async photo(photo: TripPdfPhoto, maxHeight: number) {
    const image = photo.type === "png" ? await this.pdf.embedPng(photo.bytes) : await this.pdf.embedJpg(photo.bytes);
    const scale = Math.min(this.contentWidth / image.width, maxHeight / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    this.ensure(height + 10);
    const x = this.left + (this.contentWidth - width) / 2;
    this.page.drawImage(image, { x, y: this.y - height, width, height });
    this.page.drawRectangle({ x, y: this.y - height, width, height, borderColor: COLORS.white, borderWidth: 3 });
    this.space(height + 10);
  }

  frame(x: number, y: number, width: number, height: number) {
    this.page.drawRectangle({ x, y, width, height, borderColor: COLORS.ink, borderWidth: 0.8 });
  }

  dashedLine(fromX: number, fromY: number, toX: number, toY: number) {
    this.page.drawLine({ start: { x: fromX, y: fromY }, end: { x: toX, y: toY }, thickness: 1, color: COLORS.ink, dashArray: [3, 3], lineCap: LineCapStyle.Round });
  }

  dot(x: number, y: number, radius: number) {
    this.page.drawCircle({ x, y, size: radius, color: COLORS.accent, borderColor: COLORS.ink, borderWidth: 0.8 });
  }

  drawCentered(text: string, x: number, y: number, options: TextOptions) {
    const width = this.fonts[options.font ?? "regular"].widthOfTextAtSize(this.clean(text, options.font), options.size);
    this.drawAt(text, x - width / 2, y, options);
  }

  get contentWidth() {
    return this.size.width - this.size.margin * 2;
  }

  // En-tête sobre, sans marque : type de document à gauche, date d'export à droite.
  header({ documentTitle, exportedOn }: TripPdfContent["header"]) {
    const top = this.y - 8;
    this.drawAt(documentTitle.toUpperCase(), this.left, top, { size: 8, font: "bold", color: COLORS.inkSoft });
    const width = this.fonts.regular.widthOfTextAtSize(this.clean(exportedOn), 8);
    this.drawAt(exportedOn, this.size.width - this.size.margin - width, top, { size: 8, color: COLORS.inkSoft });
    this.y = top - 8;
    this.hline(this.left, this.left + this.contentWidth, this.y);
    this.y -= 22;
  }

  // « Le saviez-vous ? » : filet corail à gauche, titre puis texte en italique.
  anecdote(title: string, text: string) {
    const size = 9;
    const lines = this.wrap(text, size, "italic", this.contentWidth - 12);
    const height = 12 + lines.length * size * 1.4 + 6;
    this.ensure(height + 6);
    this.space(4);
    this.page.drawLine({ start: { x: this.left + 1, y: this.y }, end: { x: this.left + 1, y: this.y - height }, thickness: 2, color: COLORS.accent });
    this.drawAt(title, this.left + 10, this.y - 9, { size: 8, font: "bold", color: COLORS.accent });
    let y = this.y - 12;
    for (const line of lines) {
      y -= size;
      this.drawAt(line, this.left + 10, y, { size, font: "italic", color: COLORS.inkSoft });
      y -= size * 0.4;
    }
    this.y -= height + 4;
  }

  sectionTitle(title: string) {
    this.ensure(40);
    this.text(title, { size: 14, font: "bold", gapAfter: 8 });
  }

  text(text: string, options: TextOptions) {
    const indent = options.indent ?? 0;
    for (const line of this.wrap(text, options.size, options.font, (options.width ?? this.contentWidth) - indent)) {
      this.ensure(options.size * 1.4);
      this.y -= options.size;
      this.drawAt(line, this.left + indent, this.y, options);
      this.y -= options.size * 0.4;
    }
    this.y -= options.gapAfter ?? 0;
  }

  box(text: string, { size }: { size: number }) {
    const lines = this.wrap(text, size, "regular", this.contentWidth - 20);
    const height = lines.length * size * 1.4 + 16;
    this.ensure(height);
    this.rect(this.left, this.y - height, this.contentWidth, height, COLORS.muted);
    let y = this.y - 8;
    for (const line of lines) {
      y -= size;
      this.drawAt(line, this.left + 10, y, { size, color: COLORS.inkSoft });
      y -= size * 0.4;
    }
    this.y -= height;
  }

  row(label: string, value: string, { bold = false, line = true } = {}) {
    const font = bold ? "bold" : "regular";
    this.ensure(18);
    this.y -= 12;
    this.drawAt(label, this.left, this.y, { size: 10, font });
    const width = this.fonts[font].widthOfTextAtSize(this.clean(value, font), 10);
    this.drawAt(value, this.left + this.contentWidth - width, this.y, { size: 10, font });
    this.y -= 5;
    if (line) this.hline(this.left, this.left + this.contentWidth, this.y);
    this.y -= 3;
  }

  // colored : pastille de la couleur de la case devant l'heure (livret). noteLabel : « Note », devant la note.
  item(item: TripPdfItem, { colored = false, noteLabel = "" } = {}) {
    const textWidth = this.contentWidth - TIME_COLUMN;
    const title = this.wrap(item.title, 10.5, "bold", textWidth);
    const meta = this.wrap(item.category, 8.5, "regular", textWidth);
    const description = item.description ? this.wrap(item.description, 9.5, "regular", textWidth) : [];
    const source = item.source ? this.wrap(item.source, 8.5, "regular", textWidth) : [];
    const note = item.note ? this.wrap(`${noteLabel} : ${item.note}`, 9, "italic", textWidth) : [];
    // Une activité n'est jamais coupée entre deux pages.
    this.ensure((title.length + meta.length + description.length + source.length + note.length) * 14 + 8);

    this.y -= 10.5;
    if (colored) this.page.drawCircle({ x: this.left + 3, y: this.y + 3.5, size: 3, color: CELL[item.color].strong });
    this.drawAt(item.time, this.left + (colored ? 10 : 0), this.y, { size: 10.5, font: "bold" });
    if (item.end) this.drawAt(item.end, this.left + (colored ? 10 : 0), this.y - 12, { size: 8.5, color: COLORS.inkSoft });
    this.lines(title, 10.5, "bold", COLORS.ink, true);
    this.lines(meta, 8.5, "regular", colored ? CELL[item.color].strong : COLORS.accent);
    this.lines(description, 9.5, "regular", COLORS.inkSoft);
    this.lines(source, 8.5, "regular", COLORS.inkSoft);
    this.lines(note, 9, "italic", COLORS.ink);
    this.y -= 4;
    this.hline(this.left, this.left + this.contentWidth, this.y);
    this.y -= 6;
  }

  // Carnet souvenir : un moment vécu, sans heure ni description ; moment fort : étoiles et avis du voyageur.
  moment(item: TripPdfItem) {
    const width = this.contentWidth - 14;
    const title = this.wrap(item.title, 10.5, item.highlight ? "bold" : "regular", width);
    const opinion = item.highlight?.opinion ? this.wrap(item.highlight.opinion, 9.5, "italic", width) : [];
    this.ensure((title.length + opinion.length) * 14 + (item.highlight ? 14 : 0) + 6);
    this.y -= 10.5;
    this.page.drawCircle({ x: this.left + 3, y: this.y + 3.5, size: 2.6, color: CELL[item.color].strong });
    this.lines(title, 10.5, item.highlight ? "bold" : "regular", COLORS.ink, true, 14);
    if (item.highlight) {
      this.stars(this.left + 14, this.y - 14, item.highlight.rating);
      this.y -= 14;
      this.lines(opinion, 9.5, "italic", COLORS.inkSoft, false, 14);
    }
    this.y -= 6;
  }

  // Ligne de « Mon top » : rang en grand, titre, jour, étoiles et avis.
  ranked(rank: number, entry: { title: string; day: string; rating: number; opinion: string }) {
    const indent = 30;
    const width = this.contentWidth - indent;
    const title = this.wrap(entry.title, 11.5, "bold", width);
    const opinion = entry.opinion ? this.wrap(entry.opinion, 9.5, "italic", width) : [];
    this.ensure((title.length + opinion.length) * 15 + 34);
    this.y -= 12;
    this.drawAt(String(rank), this.left, this.y - 4, { size: 20, font: "bold", color: COLORS.accent });
    this.lines(title, 11.5, "bold", COLORS.ink, true, indent);
    this.drawAt(entry.day, this.left + indent, this.y - 10, { size: 8.5, color: COLORS.inkSoft });
    this.stars(this.left + this.contentWidth - 52, this.y - 2, entry.rating);
    this.y -= 14;
    this.lines(opinion, 9.5, "italic", COLORS.inkSoft, false, indent);
    this.y -= 6;
    this.hline(this.left + indent, this.left + this.contentWidth, this.y);
    this.y -= 4;
  }

  // Cinq étoiles dessinées (les polices standard n'ont pas ★), pleines jusqu'à la note.
  private stars(x: number, y: number, rating: number) {
    for (let index = 0; index < 5; index += 1) {
      const filled = index < rating;
      this.page.drawSvgPath(STAR_PATH, {
        x: x + index * 10,
        y: y + 8,
        scale: 0.8,
        color: filled ? COLORS.accent : undefined,
        borderColor: filled ? COLORS.accent : COLORS.inkSoft,
        borderWidth: 0.6,
      });
    }
  }

  // Lignes pour écrire à la main jusqu'en bas de la page (au moins 3, sinon page suivante).
  notes(title: string) {
    const LINE = 20;
    this.ensure(30 + LINE * 3);
    this.space(10);
    if (title) this.text(title, { size: 9, font: "bold", color: COLORS.inkSoft, gapAfter: 4 });
    while (this.fits(LINE)) {
      this.y -= LINE;
      this.hline(this.left, this.left + this.contentWidth, this.y);
    }
  }

  space(points: number) {
    this.y -= points;
  }

  fits(height: number) {
    return this.y - height >= this.size.margin + FOOTER_SPACE;
  }

  // Nouvelle page si la place restante est insuffisante.
  ensure(height: number) {
    if (!this.fits(height)) this.newPage();
  }

  newPage() {
    this.page = this.addPage();
    this.y = this.size.height - this.size.margin;
  }

  rect(x: number, y: number, width: number, height: number, color: RGB) {
    this.page.drawRectangle({ x, y, width, height, color });
  }

  hline(fromX: number, toX: number, y: number) {
    this.page.drawLine({ start: { x: fromX, y }, end: { x: toX, y }, thickness: 0.5, color: COLORS.line });
  }

  vline(x: number, fromY: number, toY: number) {
    this.page.drawLine({ start: { x, y: fromY }, end: { x, y: toY }, thickness: 0.5, color: COLORS.line });
  }

  // Seule mention de Biirb : en petit, à côté du numéro de page.
  footers(pageLabel: TripPdfContent["pageLabel"]) {
    const pages = this.pdf.getPages();
    pages.forEach((page, index) => {
      this.page = page;
      const y = this.size.margin - 18;
      const label = pageLabel(index + 1, pages.length);
      const width = this.fonts.regular.widthOfTextAtSize(this.clean(label), 7.5);
      this.drawAt(label, this.left + this.contentWidth - width, y, { size: 7.5, color: COLORS.inkSoft });
    });
  }

  drawAt(text: string, x: number, y: number, { size, font = "regular", color = COLORS.ink }: TextOptions) {
    this.page.drawText(this.clean(text, font), { x, y, size, font: this.fonts[font], color });
  }

  wrap(text: string, size: number, font: keyof Fonts = "regular", maxWidth: number) {
    const measure = (value: string) => this.fonts[font].widthOfTextAtSize(value, size);
    const lines: string[] = [];
    let current = "";
    for (const word of this.clean(text, font).split(" ").filter(Boolean)) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      // Mot plus long que la ligne (URL…) : coupé.
      current = word;
      while (measure(current) > maxWidth) {
        let cut = current.length - 1;
        while (cut > 1 && measure(current.slice(0, cut)) > maxWidth) cut--;
        lines.push(current.slice(0, cut));
        current = current.slice(cut);
      }
    }
    if (current) lines.push(current);
    return lines.length > 0 ? lines : [""];
  }

  // Suite de lignes dans la colonne de texte (à droite de l'heure) ; la première peut partager la ligne de l'heure.
  private lines(lines: string[], size: number, font: keyof Fonts, color: RGB, firstOnCurrentLine = false, indent = TIME_COLUMN) {
    lines.forEach((line, index) => {
      if (!(firstOnCurrentLine && index === 0)) this.y -= size;
      this.drawAt(line, this.left + indent, this.y, { size, font, color });
      this.y -= size * 0.4;
    });
  }

  // Polices standard (WinAnsi) : un caractère hors de leur jeu ferait échouer tout le PDF.
  // Lettre accentuée rare → sans accent (ō → o) ; emoji, idéogrammes… retirés.
  private clean(text: string, font: keyof Fonts = "regular") {
    const supported = this.charsets[font];
    const isSupported = (value: string) => Array.from(value).every((char) => supported.has(char.codePointAt(0) ?? 0));
    return Array.from(text.replace(/\s+/g, " "))
      .map((char) => {
        if (isSupported(char)) return char;
        const plain = char.normalize("NFD").replace(/\p{Diacritic}/gu, "");
        return plain && isSupported(plain) ? plain : "";
      })
      .join("")
      .replace(/ {2,}/g, " ")
      .trim();
  }
}
