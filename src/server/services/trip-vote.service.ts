import "server-only";
import { countTripMembers, findExpiredVoteIds, findGroupVotes, findOpenVoteTargets, findRefusedAdds, upsertSuggestionVote } from "@/server/repositories/trip-group.repository";
import { insertMemberProposal, settleSuggestionVote, type TripProposal, type VoteTally } from "@/server/repositories/trip.repository";
import { notifyTripMembers } from "@/server/services/notification.service";
import { localDateTime } from "@/server/tripDays";

// Vote du groupe : dans un voyage à plusieurs, une proposition (de Biirbou ou d'un membre) s'applique seulement si le
// groupe vote pour ; un éditeur ne passe jamais outre.
const VOTE_HOURS = 48;
// Le jour même (sur place), le groupe tranche vite.
const SHORT_VOTE_MINUTES = 30;
// Ajout refusé : ni reproposé à la main, ni remis par Biirbou pendant ce délai.
export const VOTE_REFUSED_DAYS = 7;
// Résultat d'un vote encore affiché dans le planning.
const DECIDED_VISIBLE_HOURS = 24;
const MINUTE_MS = 60 * 1000;

export type VoteLock = { today: string; timeZone: string; lockedBefore: string | null };

export async function isGroupTrip(tripId: number) {
  return (await countTripMembers(tripId)) >= 2;
}

// Minuit (début du jour) à l'heure du voyage : fin du vote au plus tard la veille du jour concerné.
function dayStart(day: string, timeZone: string) {
  const guess = Date.parse(`${day}T00:00:00Z`);
  const local = localDateTime(new Date(guess), timeZone);
  return guess - (Date.parse(`${local.day}T${local.time}:00Z`) - guess);
}

// 48 h au plus, et fini avant le jour concerné (le plus tôt, ancien et nouveau jour d'un déplacement) ; ce jour-là ou
// trop près : vote court.
export function voteDeadline(days: string[], { today, timeZone }: VoteLock, now = Date.now()) {
  const first = [...days].sort()[0];
  const short = now + SHORT_VOTE_MINUTES * MINUTE_MS;
  if (first <= today) return new Date(short);
  return new Date(Math.max(short, Math.min(now + VOTE_HOURS * 60 * MINUTE_MS, dayStart(first, timeZone))));
}

// Majorité des membres, lecteurs compris ; décidé dès qu'un camp ne peut plus perdre, même si tous les autres votent
// contre lui. Égalité : le camp du propriétaire gagne. À la fin du vote : majorité des voix exprimées, égalité sans voix
// du propriétaire (ou aucune voix) : le planning reste tel quel.
export function decideVote({ members, in_favor: favor, against, owner_vote: owner, expired }: VoteTally): boolean | null {
  const left = Math.max(0, members - favor - against);
  if (favor > against + left || (favor === against + left && owner === true)) return true;
  if (against > favor + left || (against === favor + left && owner === false)) return false;
  if (!expired) return null;
  if (favor !== against) return favor > against;
  return owner === true;
}

// Décide un vote si c'est possible maintenant, et prévient tous les membres du résultat.
async function settleVote(tripId: number, suggestionId: number, lockedBefore: string | null) {
  const result = await settleSuggestionVote(tripId, suggestionId, decideVote, lockedBefore);
  if (result?.outcome === "accepted") await notifyTripMembers(tripId, null, "vote_passed", result.title);
  if (result?.outcome === "rejected") await notifyTripMembers(tripId, null, "vote_rejected", result.title);
  return result;
}

// Votes arrivés à leur fin : décidés à la lecture du voyage (aucune tâche planifiée), avant de l'afficher.
// lockedBefore : calculé seulement s'il y a un vote à décider.
export async function settleExpiredVotes(tripId: number, lockedBefore: () => string | null) {
  const expired = await findExpiredVoteIds(tripId);
  if (expired.length === 0) return;
  const before = lockedBefore();
  for (const id of expired) await settleVote(tripId, id, before);
}

// Voix d'un membre, lecteur compris ; null : voix retirée. false : proposition inconnue ou déjà décidée.
export async function castVote(userId: string, tripId: number, suggestionId: number, vote: boolean, lock: VoteLock, days: string[]) {
  if (!(await upsertSuggestionVote(tripId, suggestionId, userId, vote, voteDeadline(days, lock)))) return false;
  await settleVote(tripId, suggestionId, lock.lockedBefore);
  return true;
}

// Ajout, modification ou suppression faite à la main par un éditeur : mise au vote avec sa voix « pour » (peut suffire,
// par exemple le propriétaire dans un voyage à deux).
export async function proposeChange(userId: string, tripId: number, proposal: TripProposal, lock: VoteLock, targetDay: string | null) {
  const days = targetDay ? [proposal.day, targetDay] : [proposal.day];
  const id = await insertMemberProposal(tripId, userId, proposal, voteDeadline(days, lock));
  await notifyTripMembers(tripId, userId, "vote_opened", proposal.title);
  await settleVote(tripId, id, lock.lockedBefore);
}

export async function openVoteTargets(tripId: number) {
  return new Set(await findOpenVoteTargets(tripId));
}

// « Musée du Louvre » et « musee du louvre ! » : même activité.
function normalized(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Ajouts refusés récemment par le groupe : même titre ou même lieu (Biirbou change souvent le titre, pas le lieu).
export async function refusedByGroup(tripId: number) {
  const refused = await findRefusedAdds(tripId, VOTE_REFUSED_DAYS);
  const titles = new Set(refused.map((row) => normalized(row.title)));
  const places = new Set(refused.flatMap((row) => (row.place_name ? [normalized(row.place_name)] : [])));
  return {
    titles: refused.map((row) => row.title),
    matches: ({ title, place_name: place }: { title: string; place_name?: string | null }) =>
      titles.has(normalized(title)) || (place ? places.has(normalized(place)) : false),
  };
}

export async function groupVotes(tripId: number, userId: string) {
  return findGroupVotes(tripId, userId, DECIDED_VISIBLE_HOURS);
}
