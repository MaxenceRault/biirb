import "server-only";
import { Unzip, UnzipInflate } from "fflate";

// Lecture d'un document de voyage importé (PDF, Excel .xlsx, CSV) : fichier d'un inconnu, donc hostile par défaut.
// Type réel lu dans les octets (jamais l'extension), limites de taille avant et pendant la lecture, rien n'est gardé :
// le fichier ne vit qu'en mémoire le temps de la requête. Le texte extrait reste une DONNÉE non fiable (trip-import.service).

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
// Un PDF est envoyé tel quel à Gemini (qui le lit) : au-delà, le coût et le temps de lecture deviennent déraisonnables.
const PDF_MAX_PAGES = 20;
// .xlsx = archive zip : décompression comptée octet par octet (une « bombe » de quelques Ko peut peser des Go).
const UNZIPPED_MAX_BYTES = 20 * 1024 * 1024;
const ZIP_MAX_ENTRIES = 500;
const SHEETS_MAX = 3;
const ROWS_MAX = 400;
const COLUMNS_MAX = 26;
const CELL_MAX_CHARS = 200;
// Texte transmis à Gemini (tableur ou CSV) : assez pour un itinéraire de plusieurs semaines.
export const IMPORT_TEXT_MAX_CHARS = 40_000;

export type ImportKind = "pdf" | "xlsx" | "csv";

export class ImportFileError extends Error {
  constructor(public readonly code: "UNSUPPORTED_FILE" | "FILE_TOO_LARGE" | "UNREADABLE_FILE") {
    super(code);
  }
}

// Type d'après les premiers octets. CSV : texte sans octet nul (un binaire renommé en .csv est refusé).
export function detectImportKind(bytes: Uint8Array): ImportKind | null {
  if (bytes.length >= 5 && String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-") return "pdf";
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return "xlsx";
  if (bytes.length > 0 && !bytes.subarray(0, 4096).includes(0)) return "csv";
  return null;
}

// Nombre de pages estimé sans lire le PDF (« /Type /Page » hors « /Pages ») : une borne de coût, pas une analyse.
export function pdfPageCount(bytes: Uint8Array) {
  const text = Buffer.from(bytes).toString("latin1");
  return (text.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
}

export function checkPdf(bytes: Uint8Array) {
  if (pdfPageCount(bytes) > PDF_MAX_PAGES) throw new ImportFileError("FILE_TOO_LARGE");
}

// CSV d'un tableur : UTF-8 strict, sinon Windows-1252 (Excel en français l'enregistre souvent ainsi).
export function readCsv(bytes: Uint8Array) {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length === 0) throw new ImportFileError("UNREADABLE_FILE");
  return clip(lines.slice(0, ROWS_MAX).map((line) => line.slice(0, COLUMNS_MAX * CELL_MAX_CHARS)).join("\n"));
}

// Classeur .xlsx : seules les cellules (texte, nombres, dates) des premières feuilles, en lignes « A | B | C ».
export function readSpreadsheet(bytes: Uint8Array) {
  const files = unzipNeeded(bytes);
  const shared = files.get("xl/sharedStrings.xml");
  const strings = shared ? [...shared.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) => textOf(match[1])) : [];
  const dateStyles = dateStyleIndexes(files.get("xl/styles.xml") ?? "");
  const names = [...(files.get("xl/workbook.xml") ?? "").matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map((match) => decode(match[1]));

  const sheets = [...files.keys()]
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort((a, b) => sheetNumber(a) - sheetNumber(b))
    .slice(0, SHEETS_MAX);
  if (sheets.length === 0) throw new ImportFileError("UNREADABLE_FILE");

  const parts = sheets.map((name, index) => {
    const rows = [...files.get(name)!.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)]
      .slice(0, ROWS_MAX)
      .map((row) =>
        [...row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)]
          .slice(0, COLUMNS_MAX)
          .map(([, attributes, content = ""]) => cellText(attributes, content, strings, dateStyles))
          .join(" | ")
          .replace(/(\s*\|\s*)+$/, ""),
      )
      .filter((row) => row.replace(/[\s|]/g, "") !== "");
    return `Feuille ${names[index] ?? index + 1}\n${rows.join("\n")}`;
  });
  return clip(parts.join("\n\n"));
}

function unzipNeeded(bytes: Uint8Array) {
  const wanted = (name: string) =>
    name === "xl/workbook.xml" || name === "xl/sharedStrings.xml" || name === "xl/styles.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(name);
  const chunks = new Map<string, Uint8Array[]>();
  let entries = 0;
  let total = 0;
  // fflate peut transformer l'exception levée pendant la décompression : la raison est gardée à part.
  let tooLarge = false;
  const unzip = new Unzip((file) => {
    if (++entries > ZIP_MAX_ENTRIES) throw new ImportFileError("UNREADABLE_FILE");
    // Les autres fichiers de l'archive (images, macros…) ne sont jamais décompressés.
    if (!wanted(file.name)) return;
    chunks.set(file.name, []);
    file.ondata = (error, data) => {
      if (error) throw new ImportFileError("UNREADABLE_FILE");
      total += data.length;
      if (total > UNZIPPED_MAX_BYTES) {
        tooLarge = true;
        throw new ImportFileError("FILE_TOO_LARGE");
      }
      chunks.get(file.name)!.push(data);
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  try {
    unzip.push(bytes, true);
  } catch (error) {
    if (tooLarge) throw new ImportFileError("FILE_TOO_LARGE");
    throw error instanceof ImportFileError ? error : new ImportFileError("UNREADABLE_FILE");
  }
  if (!chunks.has("xl/workbook.xml")) throw new ImportFileError("UNSUPPORTED_FILE");
  return new Map([...chunks].map(([name, parts]) => [name, Buffer.concat(parts).toString("utf8")]));
}

function sheetNumber(name: string) {
  return Number(name.match(/sheet(\d+)\.xml$/)![1]);
}

// Formats de date intégrés à Excel (14 à 22, 45 à 47) et formats personnalisés qui contiennent jour, mois ou année.
function dateStyleIndexes(styles: string) {
  const custom = new Map([...styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].map((match) => [Number(match[1]), match[2]]));
  const isDate = (id: number) =>
    (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dmy]/i.test((custom.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]/g, ""));
  const xfs = styles.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? "";
  return new Set([...xfs.matchAll(/<xf\b([^>]*)/g)].flatMap((match, index) => (isDate(Number(match[1].match(/numFmtId="(\d+)"/)?.[1] ?? 0)) ? [index] : [])));
}

function cellText(attributes: string, content: string, strings: string[], dateStyles: Set<number>) {
  const type = attributes.match(/\bt="(\w+)"/)?.[1];
  const value = content.match(/<v>([\s\S]*?)<\/v>/)?.[1];
  let text = "";
  if (type === "s") text = strings[Number(value)] ?? "";
  else if (type === "inlineStr") text = textOf(content);
  else if (type === "b") text = value === "1" ? "VRAI" : "FAUX";
  else if (value !== undefined) {
    const number = Number(value);
    const style = Number(attributes.match(/\bs="(\d+)"/)?.[1] ?? -1);
    text = type === undefined && dateStyles.has(style) && Number.isFinite(number) ? excelDate(number) : decode(value);
  }
  return text.replace(/\s+/g, " ").trim().slice(0, CELL_MAX_CHARS);
}

// Date Excel (jours depuis le 30/12/1899) → AAAA-MM-JJ, avec l'heure si la cellule en a une.
function excelDate(serial: number) {
  const date = new Date(Math.round((serial - 25569) * 86_400_000));
  if (Number.isNaN(date.getTime())) return String(serial);
  const iso = date.toISOString();
  return serial % 1 === 0 ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

function textOf(xml: string) {
  return decode([...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((match) => match[1]).join(""));
}

function decode(text: string) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => safeChar(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal: string) => safeChar(Number(decimal)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function safeChar(code: number) {
  return code > 0x1f && code < 0x110000 ? String.fromCodePoint(code) : " ";
}

function clip(text: string) {
  // Caractères de contrôle retirés (sauf saut de ligne) ; balises neutralisées comme pour tout texte d'utilisateur.
  return text.replace(/[^\P{Cc}\n]/gu, " ").replace(/[<>]/g, " ").slice(0, IMPORT_TEXT_MAX_CHARS);
}
