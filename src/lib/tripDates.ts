// Jours d'un voyage (AAAA-MM-JJ) en heure locale de l'appareil : planning, copilote, accueil.

// Midi local : la date ne glisse pas selon le fuseau horaire.
export function parseDay(day: string) {
  return new Date(`${day}T12:00:00`);
}

// Jour de l'appareil (AAAA-MM-JJ) : en voyage, le jour local du voyageur.
export function localDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// Où en est le voyageur par rapport à son voyage (dates AAAA-MM-JJ : l'ordre des chaînes est chronologique).
export function tripMoment(trip: { start_date: string; end_date: string }, today: string) {
  const days = tripDays(trip.start_date, trip.end_date);
  if (today < trip.start_date) {
    return { kind: "before" as const, days: Math.round((parseDay(trip.start_date).getTime() - parseDay(today).getTime()) / 86_400_000) };
  }
  if (today > trip.end_date) return { kind: "after" as const };
  return { kind: "during" as const, day: days.indexOf(today) + 1, total: days.length };
}

// « HH:MM » → minutes depuis minuit.
export function minutesOf(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

// Heure de fin d'une activité (début + durée, au-delà de minuit : heure du lendemain) ; null si la durée est inconnue.
export function endTime(start: string, durationMinutes: number | null | undefined) {
  if (!durationMinutes) return null;
  const end = (minutesOf(start) + durationMinutes) % (24 * 60);
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
}

// « 14:00 – 16:30 », ou l'heure de début seule si la durée est inconnue.
export function timeLabel(start: string, durationMinutes: number | null | undefined) {
  const end = endTime(start, durationMinutes);
  return end ? `${start} – ${end}` : start;
}

export function tripDays(start: string, end: string) {
  const days: string[] = [];
  for (let date = parseDay(start); date <= parseDay(end); date.setDate(date.getDate() + 1)) {
    days.push(localDay(date));
  }
  return days;
}

// Jour AAAA-MM-JJ décalé de `count` jours (calcul en UTC : indépendant du fuseau).
export function addDays(day: string, count: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

// Après le voyage : carnet, avis et retour pour Biirbou modifiables pendant ce délai, puis figés (bilan, carte et PDF
// restent consultables). Pas de relance : le voyageur a un mois.
export const TRIP_AFTER_DAYS = 30;

// Dernier jour (inclus) de l'après-voyage.
export function afterTripUntil(endDate: string) {
  return addDays(endDate, TRIP_AFTER_DAYS);
}
