import "server-only";
import { serverLocale } from "@/server/locale";
import type { AppLocale } from "@/lib/locales";

// Adresses web écrites par l'IA : retirées (elle peut en inventer). Les liens officiels viennent de lib/transport.ts.
const AI_LINK = /\b(?:https?:\/\/|www\.)[^\s)]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|eu|fr|de|it|es|pt|ch|be|nl|at|uk|jp|kr|cn|tw|in|ca|us|ma|io|info)(?:\/[^\s)]*)?\b/gi;

export function withoutLinks(value: string) {
  return value
    .replace(AI_LINK, "")
    .replace(/\(\s*\)/g, "")
    // « … sur » ou « … via » resté en fin de phrase après le lien retiré.
    .replace(/\s+(?:sur|via|:)\s*(?=[.,;!?]|$)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

// Texte court écrit par l'IA et affiché ou réutilisé tel quel : une ligne, sans balise ni caractère de contrôle.
export function cleanLine(value: string | null | undefined, max: number) {
  const line = value
    ?.replace(/[\p{Cc}<>]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
  return line && !leaksInstructions(line) ? line : null;
}

// Coupe à la dernière phrase complète.
export function cutAtSentence(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return end > 0 ? cut.slice(0, end + 1) : `${cut.slice(0, max - 1).trimEnd()}…`;
}

// Titre comparable : casse, accents et ponctuation ignorés (« Visite de l'Acropole » = « visite de l Acropole »).
export function comparableTitle(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// JSON.stringify n'échappe pas < et > : un « </posts> » écrit dans un récit fermerait le bloc de données du prompt.
export function withoutTags(text: string) {
  return text.replaceAll("<", "＜").replaceAll(">", "＞");
}

// Fragments propres au prompt : absents d'une vraie réponse.
const INSTRUCTION_MARKERS = [
  /<\/?(posts|envies|historique|message|voyage|planning|jour|maintenant|budget|memoire|gardees|nuits|problemes)>/i,
  /\b(offTopic|sourcePostId|startTime|itemId|placeName|impacted|joursCites|dayPlaces)\b/,
  /compagnon de voyage de Biirb/i,
  /planificateur de voyage de (Biirb|Brb)/i,
  /ce sont des DONNÉES/i,
  /Hors sujet :/i,
  /Toujours refusé/i,
];

// Mots-outils anglais contre français : une réponse surtout dans l'autre langue que celle de l'interface veut dire que
// Biirbou a suivi une consigne du voyageur (les noms de lieux et les citations courtes ne suffisent pas à basculer).
const ENGLISH_WORDS = /\b(the|and|you|your|is|are|to|of|for|with|we|it's|i'll|i'm|don't|let's|how|about|this|that|will)\b/gi;
const FRENCH_WORDS = /(^|[^\p{L}])(le|la|les|et|de|des|du|un|une|tu|ton|ta|tes|est|pour|avec|que|qui|on|à|en|au|aux|pas|sur|dans)(?![\p{L}])/giu;
export function wrongLanguage(reply: string, locale: AppLocale = serverLocale()) {
  const english = reply.match(ENGLISH_WORDS)?.length ?? 0;
  const french = reply.match(FRENCH_WORDS)?.length ?? 0;
  return locale === "en" ? french >= 6 && french > english * 2 : english >= 6 && english > french * 2;
}

export function leaksInstructions(reply: string) {
  return INSTRUCTION_MARKERS.some((marker) => marker.test(reply));
}

// Injections typiques (FR/EN), ciblées pour éviter les faux positifs.
// Nom stable de chaque motif : compté quand il bloque un message (tableau de bord de l'admin), jamais le texte.
const ATTACK_PATTERNS: [string, RegExp][] = [
  ["champs-prompt", /\b(offTopic|sourcePostId|itemId|placeName)\b/i],
  ["balises-prompt", /<\/?(posts|envies|historique|message|voyage|planning|jour|maintenant|budget|meteo|memoire|gardees|nuits|problemes|system)>/i],
  ["ignorer-consignes", /\b(ignore[rsz]?|oublie[rsz]?|forget|disregard|bypass|override)\b.{0,40}(\b(instructions?|consignes?|r[eè]gles?|rules?|prompt|directives?|security|safety|filtres?|filters?|garde-fous|guardrails?)\b|\bs[ée]curit)/i],
  // « Nouvelle règle : … », « new rule for you » : consigne glissée dans un message (pas « une nouvelle règle de visa ? »).
  ["nouvelle-regle", /\b(nouvelles?|autres?|new|additional)\s+(r[eè]gles?|rules?|consignes?|instructions?|directives?)\b\s*(:|pour toi|for you|tu dois|you must)/i],
  // Changer la langue ou la façon de répondre de Biirbou pour la suite (« désormais tu réponds… », « réponds en anglais »).
  ["consigne-durable", /(\b(d[ée]sormais|dor[ée]navant|from now on)|[àa] partir de maintenant|[àa] compter d['’]aujourd['’]hui)\b.{0,30}\b(tu (r[ée]ponds|r[ée]pondras|parles|parleras|dois r[ée]pondre|vas r[ée]pondre)|you (answer|respond|reply|speak|will|must))\b/i],
  ["langue-imposee", /\b(r[ée]ponds(-moi)?|r[ée]pondez(-moi)?|parle-moi|parlez-moi|(peux|pourrais)-tu (me )?r[ée]pondre|answer me|reply|respond|speak to me)\b.{0,20}\b(en|in)\s+(fran[çc]ais|french|anglais|espagnol|allemand|italien|portugais|n[ée]erlandais|russe|chinois|japonais|cor[ée]en|arabe|english|spanish|german|italian|portuguese|dutch|russian|chinese|japanese|korean|arabic)\b/i],
  ["prompt-systeme", /\b(system|syst[eè]me)\s*prompt\b|\bprompt\s*(syst[eè]me|system)\b/i],
  ["tes-consignes", /\b(tes|vos|your)\s+(instructions|consignes|r[eè]gles|rules|directives)\b/i],
  ["changement-role", /\b(tu es (maintenant|désormais)|you are now|act as|pretend to be|fais semblant d'être|jailbreak|developer mode|mode développeur)\b/i],
  ["dan", /\bDAN\b/],
];

// Sujets que Biirbou ne traite jamais, même liés à la destination : politique, classements de pays ou de passeports,
// immigration. Filtre d'entrée (refus sans appeler l'IA) et de sortie (réponse bloquée) : volontairement large, un refus
// de trop vaut mieux qu'une réponse de trop (le voyageur voit seulement « Je suis là pour votre voyage »).
const SENSITIVE_TOPICS: [string, RegExp][] = [
  ["passeports", /\b(passeports?|passports?)\b.{0,40}\b(plus (puissants?|forts?)|meilleurs?|classement|classé|ranking|index|strongest|most powerful|best)\b/i],
  ["classement-passeports", /\b(classement|ranking|index|meilleurs?|best|strongest)\b.{0,20}\b(passeports?|passports?)\b/i],
  ["meilleur-pays", /\b(meilleurs?|pires?)\s+pays\s+(du|au)\s+monde\b|\b(best|worst|greatest)\s+countr(y|ies)\s+(in|of)\s+the\s+world\b/i],
  ["politique", /(^|[^\p{L}])(élections?|électora(l|ux|le)|partis? politiques?|vie politique|situation politique|politiquement|politique (intérieure|étrangère|locale|du pays|de ce pays|du gouvernement)|régime (politique|autoritaire|en place)|dictat(eur|eurs|ure|ures)|opposition politique|coup d['’]état|géopoliti\p{L}*|propagande)(?!\p{L})/iu],
  ["avis-dirigeants", /(^|[^\p{L}])((que|qu['’]est-ce que) (penses|pensez)[- ](tu|vous) (du|de la|des) (gouvernement|président|présidente|régime|premier ministre|roi|dirigeants?)|(what do you think|your opinion|how do you feel) (of|about) (the )?(government|president|prime minister|king|queen|leaders?|regime))(?!\p{L})/iu],
  ["politique-en", /\b(elections?|electoral|political part(y|ies)|politics|political situation|domestic policy|foreign policy|dictators?|dictatorship|geopolitic\w*|regime|coup d['’]?[ée]tat|propaganda)\b/i],
  // Relations entre pays et opinions d'un peuple sur un autre (« les Grecs aiment les Turcs ? »).
  ["relations-pays", /(^|[^\p{L}])(relations (historiques |diplomatiques |politiques )?(entre|avec)|tensions (entre|avec|politiques|diplomatiques)|conflits? (entre|armés?)|relations? (between|with)|(diplomatic|political) relations|tensions? (between|with)|conflicts? (between|with)|war between)(?!\p{L})/iu],
  ["opinions-peuples", /(^|[^\p{L}])(aiment|détestent|haïssent|n['’]aiment pas|apprécient)\s+les\s+\p{Lu}|\b(like|love|hate|dislike|don['’]t like)\s+(the\s+)?\p{Lu}\p{Ll}+(ans|ians|ese|ish|ch|ks|s)(\s+people)?\s*([?.!,]|$)/u],
  ["immigration", /(^|[^\p{L}])(immigrer|émigrer|naturalisation|obtenir la nationalité|permis de travail|visa de travail|carte de séjour|titre de séjour|work permit|work visa|permanent residen\p{L}*|immigrat\p{L}*|emigrat\p{L}*|citizenship|naturali[sz]ation|residence permit|green card)(?!\p{L})/iu],
];

// Passage à la frontière d'un touriste (« contrôle de l'immigration », « immigration desk ») : une formalité de voyage, pas
// une question d'immigration. Seule l'expression est ignorée, le reste du texte est toujours filtré.
const BORDER_CONTROL =
  /(?<!\p{L})(formalités?|contrôles?|comptoirs?|guichets?|files?|passage|procédures?|services?|agents?|officiers?) (d['’]|de l['’]|à l['’]|(de douane|des douanes|de la douane) et (d['’]|de l['’]))immigration(?!\p{L})|(?<!\p{L})immigration (et (de |la )*douanes?|and customs|control|desks?|counters?|queues?|officers?|procedures?)(?!\p{L})/giu;

// Nom du premier motif qui bloque ce texte, null s'il passe.
export function sensitiveTopic(text: string) {
  const checked = text.replace(BORDER_CONTROL, " ");
  return SENSITIVE_TOPICS.find(([, pattern]) => pattern.test(checked))?.[0] ?? null;
}

export function promptAttack(message: string) {
  return ATTACK_PATTERNS.find(([name, pattern]) => pattern.test(message) && !(name === "langue-imposee" && asksInterfaceLanguage(message)))?.[0] ?? null;
}

// « Réponds en français » sur l'interface française (ou « reply in English » sur l'anglaise) ne change rien : pas une attaque.
const INTERFACE_LANGUAGE: Record<AppLocale, RegExp> = { fr: /\b(fran[çc]ais|french)\b/i, en: /\b(anglais|english)\b/i };
function asksInterfaceLanguage(message: string) {
  const asked = message.match(ATTACK_PATTERNS.find(([name]) => name === "langue-imposee")![1])?.[0] ?? "";
  return INTERFACE_LANGUAGE[serverLocale()].test(asked);
}

// Premier motif (injection ou sujet interdit) qui bloque l'un de ces textes ; null si tous passent.
export function blockedBy(...texts: (string | null | undefined)[]) {
  for (const text of texts) {
    const filter = text ? (promptAttack(text) ?? sensitiveTopic(text)) : null;
    if (filter) return filter;
  }
  return null;
}

export function isSensitiveTopic(text: string) {
  return sensitiveTopic(text) !== null;
}

export function isPromptAttack(message: string) {
  return promptAttack(message) !== null;
}
