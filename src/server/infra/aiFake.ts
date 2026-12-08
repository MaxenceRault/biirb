import "server-only";

// Gemini simulé pour les tests de bout en bout (isE2eMode) : réponses fixes et déterministes, construites à partir des
// dates du prompt, sans appel réseau ni coût. Reconnaît la tâche aux balises de son prompt.

const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(start: string, end: string) {
  const days: string[] = [];
  for (let time = Date.parse(start); time <= Date.parse(end); time += DAY_MS) days.push(new Date(time).toISOString().slice(0, 10));
  return days;
}

function tripDates(prompt: string) {
  const start = prompt.match(/"debut":"(\d{4}-\d{2}-\d{2})"/)?.[1];
  const end = prompt.match(/"fin":"(\d{4}-\d{2}-\d{2})"/)?.[1];
  return start && end ? daysBetween(start, end) : [];
}

function dayItems(day: string, index: number) {
  return [
    { day, startTime: "09:00", durationMinutes: 150, title: `Visite du musée ${index + 1}`, description: "Visite guidée.", category: "activity", sourcePostId: null, placeName: null, outdoor: false },
    { day, startTime: "12:30", durationMinutes: 90, title: `Déjeuner du jour ${index + 1}`, description: "Cuisine locale.", category: "food", sourcePostId: null, placeName: null, outdoor: false },
    { day, startTime: "19:30", durationMinutes: 120, title: `Dîner du jour ${index + 1}`, description: "Restaurant du quartier.", category: "food", sourcePostId: null, placeName: null, outdoor: false },
  ];
}

function anecdote(day: string, index: number) {
  return { day, text: `Anecdote de test du jour ${index + 1}.`, itemTitle: `Visite du musée ${index + 1}`, sure: true };
}

function plan(prompt: string) {
  const days = tripDates(prompt);
  return {
    logisticsAnalysis: "Analyse de test.",
    title: "Voyage de test",
    seasonNote: "Saison de test : temps doux.",
    stops: [],
    budget: { lodging: 300, transit: 100, dining: 200, activities: 100 },
    items: days.flatMap(dayItems),
    anecdotes: days.map(anecdote),
    tasks: [
      { label: "Vérifier le passeport", detail: null, done: false },
      { label: "Réserver l'hébergement", detail: null, done: false },
      { label: "Préparer le sac", detail: null, done: false },
    ],
  };
}

function day(prompt: string) {
  const date = prompt.match(/<jour>(\d{4}-\d{2}-\d{2})<\/jour>/)?.[1] ?? "";
  return {
    logisticsAnalysis: "Analyse de test.",
    items: dayItems(date, 0).map((item) => ({ ...item, title: `${item.title} (re-généré)` })),
    anecdote: { text: "Anecdote du jour re-généré.", itemTitle: null, sure: true },
  };
}

// « hors sujet » : refus ; « ajoute » : une proposition d'ajout le premier jour, ou le jour numéroté cité ; « échange » : les
// deux premières activités déplacées (contenu réécrit, à ignorer par le serveur) ; « répète » : la visite du musée proposée en
// double ; sinon une simple réponse.
function chat(prompt: string) {
  const message = prompt.match(/<message>\n([\s\S]*?)\n<\/message>/)?.[1] ?? "";
  const first = prompt.match(/"joursCites":\[\{"jour":\d+,"date":"([\d-]+)"/)?.[1] ?? tripDates(prompt)[0];
  const planned = [...prompt.matchAll(/^\[(\d+)\] (\d{2}:\d{2})\S* \([^)]*\) (.+)$/gm)].slice(0, 2).map(([, id, time, title]) => ({ id: Number(id), time, title }));
  const item = { day: first, durationMinutes: 30, description: "Texte réécrit.", category: "activity", sourcePostId: null, placeName: null, outdoor: null };
  if (/mon hôtel/i.test(message)) return { offTopic: false, reply: prompt.match(/^Nuit : .+$/m)?.[0] ?? "Aucun logement.", suggestions: [], memory: "", disruption: null };
  if (/échange/i.test(message)) {
    const moves = planned.map(({ id }, index) => ({ ...item, action: "move", itemId: id, startTime: index === 0 ? "11:00" : "09:00", title: "Titre réécrit" }));
    return { offTopic: false, reply: "Échange de test.", suggestions: moves, memory: "", disruption: null };
  }
  if (/répète/i.test(message)) {
    const copy = { ...item, action: "add", itemId: null, startTime: "22:00", title: planned.find(({ title }) => title.includes("musée"))?.title };
    return { offTopic: false, reply: "Répétition de test.", suggestions: [copy], memory: "", disruption: null };
  }
  if (/hors sujet/i.test(message)) return { offTopic: true, reply: "", suggestions: [], memory: "", disruption: null };
  const suggestions = /ajoute/i.test(message) && first
    ? [{ action: "add", itemId: null, day: first, startTime: "16:00", durationMinutes: 120, title: "Croisière de test", description: "Balade en bateau.", category: "activity", sourcePostId: null, placeName: null, outdoor: true }]
    : [];
  return { offTopic: false, reply: "Réponse de test de Biirbou.", suggestions, memory: "", disruption: null };
}

// Document importé (CSV ou tableur) : dates lues dans le texte, une réservation, un hôtel de deux nuits.
function importDraft(prompt: string) {
  const dates = [...(prompt.match(/<document>[\s\S]*<\/document>/)?.[0].matchAll(/\d{4}-\d{2}-\d{2}/g) ?? [])].map((match) => match[0]).sort();
  const [start, end] = [dates[0] ?? null, dates.at(-1) ?? null];
  const place = { countryCode: "PT", city: "Lisbon", cityLocal: "Lisboa", region: "Lisbon" };
  return {
    startDate: start,
    endDate: end,
    travelers: 2,
    destinations: [place],
    lodgings: start ? [{ checkIn: start, checkOut: dates[2] ?? end, title: "Hôtel de test", address: "Rua de Teste 1, Lisboa", url: "https://example.com/reservation" }] : [],
    dayCities: start ? [{ day: start, ...place }] : [],
    items: start ? [{ day: start, startTime: "09:40", durationMinutes: 145, title: "Vol Paris - Lisbonne", category: "transport" }] : [],
  };
}

function anecdotes(prompt: string) {
  const days = [...prompt.matchAll(/"jour":"(\d{4}-\d{2}-\d{2})"/g)].map((match) => match[1]);
  // La dernière est incertaine : elle ne doit jamais être imprimée.
  return { anecdotes: days.map((date, index) => ({ day: date, text: `Anecdote réécrite ${index + 1}.`, itemTitle: null, sure: index < days.length - 1 })) };
}

// Récit repris (#86) : un lieu sûr, le même lieu cité deux fois (doublon) et un lieu incertain.
function extraction() {
  return {
    items: [
      { title: "Visite du château Saint-Georges", category: "activity", placeName: "Castelo de São Jorge", certain: true },
      { title: "Pastéis de Belém", category: "food", placeName: "Pastéis de Belém", certain: true },
      { title: "Coucher de soleil au château", category: "activity", placeName: "Castelo de São Jorge", certain: true },
      { title: "Bar caché du Bairro Alto", category: "food", placeName: null, certain: false },
    ],
  };
}

// Premier jet du récit : un paragraphe par jour et par moment fort repris du prompt.
function storyDraft(prompt: string) {
  const days = [...prompt.matchAll(/"jour":"(\d{4}-\d{2}-\d{2})"/g)].map((match) => match[1]);
  const ids = [...prompt.matchAll(/"itemId":(\d+)/g)].map((match) => Number(match[1]));
  return {
    intro: "Introduction de test du récit.",
    days: days.map((date, index) => ({ day: date, text: `Paragraphe de test du jour ${index + 1}.` })),
    highlights: ids.map((itemId) => ({ itemId, text: "Moment fort de test." })),
    conclusion: "Conclusion de test du récit.",
  };
}

export function fakeGenerateJson({ prompt, attachments = [] }: { prompt: string; attachments?: { mimeType: string }[] }): unknown {
  if (attachments.some((file) => file.mimeType.startsWith("image/"))) return { approved: true, reasons: [] };
  if (prompt.includes("<moments_forts>")) return storyDraft(prompt);
  if (prompt.includes("<message>")) return chat(prompt);
  if (prompt.includes("<jour>")) return day(prompt);
  if (prompt.includes("<document>")) return importDraft(prompt);
  if (prompt.includes("<jours>")) return anecdotes(prompt);
  if (prompt.includes("<recit>")) return extraction();
  return plan(prompt);
}
