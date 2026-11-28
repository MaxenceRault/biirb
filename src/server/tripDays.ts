import "server-only";
import { type TripItemRow } from "@/server/repositories/trip.repository";
import { endTime } from "@/lib/tripDates";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const PARIS_TIME = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

// « 14:00-16:30 » pour le prompt (fin = début + durée), ou l'heure de début seule si la durée est inconnue.
export function timeRange(item: Pick<TripItemRow, "start_time" | "duration_minutes">) {
  const end = endTime(item.start_time, item.duration_minutes);
  return end ? `${item.start_time}-${end}` : item.start_time;
}

export function localDateTime(now: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

// Jours AAAA-MM-JJ → plages de jours consécutifs.
export function dayRanges(days: string[]) {
  const ranges: { start: string; end: string }[] = [];
  for (const day of days.sort()) {
    const last = ranges.at(-1);
    if (last && Date.parse(day) - Date.parse(last.end) === DAY_MS) last.end = day;
    else ranges.push({ start: day, end: day });
  }
  return ranges;
}

export function tripLength(startDate: string, endDate: string) {
  return Math.round((Date.parse(endDate) - Date.parse(startDate)) / DAY_MS) + 1;
}

// Dates AAAA-MM-JJ : l'ordre des chaînes est chronologique.
export function isDuringTrip(startDate: string, endDate: string, day: string) {
  return day >= startDate && day <= endDate;
}

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// Midi UTC : la date ne glisse pas selon le fuseau du serveur.
export const utcDay = (day: string) => new Date(`${day}T12:00:00Z`);

export function allTripDays(startDate: string, endDate: string) {
  return Array.from({ length: tripLength(startDate, endDate) }, (_, index) =>
    new Date(Date.parse(`${startDate}T12:00:00Z`) + index * DAY_MS).toISOString().slice(0, 10),
  );
}
