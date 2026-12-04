import { z } from "zod";
import { archetypeSlugSchema } from "@/schemas/archetype.schema";
import { TRIP_MAX_TRAVELERS } from "@/schemas/trip-share.schema";

// 3 mois maximum, début et fin inclus (même limite que la contrainte SQL trip_max_length_check).
export const TRIP_MAX_DAYS = 92;
export const TRIP_ITEM_CATEGORIES = ["transport", "lodging", "activity", "food"] as const;
// Couleur d'une case (vue Tableau, PDF) : mêmes clés que la contrainte SQL et les tokens --color-cell-* de globals.css.
export const TRIP_ITEM_COLORS = ["coral", "sky", "mint", "sun", "lavender", "sand", "rose", "slate"] as const;
export const TRIP_SUGGESTION_ACTIONS = ["add", "update", "delete"] as const;
export const TRIP_PDF_TEMPLATES = ["classic", "table", "booklet"] as const;
// Changements de Biirbou annulables (« Annuler », le plus récent d'abord), pendant TRIP_UNDO_HOURS.
export const TRIP_PLAN_CHANGE_KINDS = ["suggestion", "regenerate", "regenerate_day"] as const;
export type TripPlanChangeKind = (typeof TRIP_PLAN_CHANGE_KINDS)[number];
export const TRIP_UNDO_HOURS = 24;
// Temps du jour (prévisions MET Norway), du plus clément au plus gênant pour une activité dehors.
export const TRIP_WEATHER_KINDS = ["clear", "partly", "cloudy", "fog", "rain", "snow", "storm"] as const;
export type TripWeatherKind = (typeof TRIP_WEATHER_KINDS)[number];
// Temps qui compromettent une activité en extérieur (alerte du planning), du moins grave au plus grave.
export const TRIP_WEATHER_RISKS = ["rain", "snow", "storm"] as const satisfies readonly TripWeatherKind[];
export type TripWeatherRisk = (typeof TRIP_WEATHER_RISKS)[number];
// Court : limite le coût par message.
export const TRIP_MESSAGE_MAX = 500;
// Modes des temps de trajet (OpenRouteService, comme le type travel_profile) : pas de transports en commun.
export const TRAVEL_PROFILES = ["foot-walking", "driving-car"] as const;
export type TravelProfile = (typeof TRAVEL_PROFILES)[number];
// Énergie du voyageur (« Que faire maintenant ? ») : fatigué, motivé, envie de détente.
export const TRIP_ENERGY_LEVELS = ["tired", "motivated", "relaxed"] as const;
export type TripEnergyLevel = (typeof TRIP_ENERGY_LEVELS)[number];
// Motifs d'imprévus (« Adapter ma journée ») : valeurs connues, traduites par le serveur en libellés fixes pour Biirbou.
// La fatigue passe par l'énergie (TRIP_ENERGY_LEVELS).
export const TRIP_DISRUPTIONS = ["rain", "closed", "late", "cancelled", "budget", "wish"] as const;
export type TripDisruption = (typeof TRIP_DISRUPTIONS)[number];
// « Je suis à… » : un quartier ou un lieu.
export const TRIP_PLACE_MAX = 100;
// Mêmes limites que trip_destination et trip.instructions (db/migrations).
export const TRIP_MAX_DESTINATIONS = 8;
export const TRIP_INSTRUCTIONS_MAX = 1000;
// Mémoire du voyage retenue par Biirbou : même limite que trip.memory.
export const TRIP_MEMORY_MAX = 600;
// Notes des voyageurs (mêmes limites que trip.notes et trip_item.note, db/migrations).
export const TRIP_NOTES_MAX = 5000;
export const TRIP_ITEM_NOTE_MAX = 1000;

// Numéro GeoNames d'un lieu (src/server/places) : son existence est vérifiée par le serveur.
export const placeIdSchema = z.number().int().positive().max(2_147_483_647);
const isoDate = z.iso.date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
// Durée d'une activité en minutes : mêmes bornes que la contrainte SQL de trip_item.duration_minutes.
export const TRIP_ITEM_MIN_DURATION = 5;
export const TRIP_ITEM_MAX_DURATION = 1440;
const duration = z.number().int().min(TRIP_ITEM_MIN_DURATION).max(TRIP_ITEM_MAX_DURATION);
const euros = z.number().int().min(0).max(1_000_000);

export const idParamSchema = z.coerce.number().int().positive().max(2_147_483_647);
// Voyage dans l'URL et l'API : son identifiant public (UUID), jamais la clé interne.
export const tripIdParamSchema = z.uuid();
// Jour d'un voyage dans l'URL (AAAA-MM-JJ).
export const dayParamSchema = isoDate;
// En-tête If-Match (verrouillage optimiste) : version de l'activité ou du voyage lue par le client, ex. "3".
export const ifMatchSchema = z
  .string()
  .regex(/^"[1-9][0-9]{0,8}"$/)
  .transform((value) => Number(value.slice(1, -1)));

// Étape du voyage : un lieu choisi dans la liste (ville, région, île ou pays).
const tripDestinationSchema = z.strictObject({ placeId: placeIdSchema });

// Réservations reprises d'un document importé (gardées à la création) : assez pour un long voyage, borné pour le prompt.
export const TRIP_IMPORT_MAX_ITEMS = 60;
// Lieux et activités extraits d'un récit (#86) : même limite que post_extraction (db/migrations).
export const POST_EXTRACTION_MAX_ITEMS = 30;
const postIdSchema = z.number().int().positive().max(2_147_483_647);
// POST /api/v1/trips/from-post : récit à reprendre en voyage.
export const tripFromPostSchema = z.strictObject({ postId: postIdSchema });

// Curseurs « Affinez vos envies » (5 crans, -2 à +2 ; absent : peu importe). Valeurs fixes, jamais de texte.
export const TRIP_PREFERENCE_KEYS = ["budget", "pace", "effort", "setting", "focus", "offbeat"] as const;
export type TripPreferenceKey = (typeof TRIP_PREFERENCE_KEYS)[number];
const preferenceLevel = z.number().int().min(-2).max(2);
export const tripPreferencesSchema = z.strictObject({
  budget: preferenceLevel.optional(),
  pace: preferenceLevel.optional(),
  effort: preferenceLevel.optional(),
  setting: preferenceLevel.optional(),
  focus: preferenceLevel.optional(),
  offbeat: preferenceLevel.optional(),
});
export type TripPreferences = z.infer<typeof tripPreferencesSchema>;

// PUT /api/v1/trips/[id]/suggestions/[suggestionId]/vote : voix consultative d'un membre (#47) ; true pour, false contre.
export const suggestionVoteSchema = z.strictObject({ vote: z.boolean() });

// PUT /api/v1/trips/[id]/days/[day]/lodging : logement de la nuit (titre obligatoire, adresse et lien facultatifs).
// Lien en https uniquement (même contrainte qu'en base) : jamais javascript:, data: ni http:.
export const tripLodgingSchema = z.strictObject({
  title: z.string().trim().min(1).max(100),
  address: z
    .string()
    .trim()
    .max(300)
    .transform((value) => value || null)
    .nullable()
    .optional(),
  url: z
    .union([z.literal(""), z.url({ protocol: /^https$/ }).max(500).regex(/^https:\/\/[^\s<>"]+$/)])
    .transform((value) => value || null)
    .nullable()
    .optional(),
});
export type TripLodgingInput = z.infer<typeof tripLodgingSchema>;

// Pass voyage offerts en une fois à un compte (administration).
export const TRIP_PASS_GIFT_MAX = 10;
// Nom d'une campagne d'inscription (même limite que pass_campaign.name).
export const CAMPAIGN_NAME_MAX = 80;

export const createTripSchema = z
  .strictObject({
    // La première est la destination principale (cartes) ; Biirbou construit le parcours le plus logique.
    destinations: z.array(tripDestinationSchema).min(1).max(TRIP_MAX_DESTINATIONS),
    startDate: isoDate,
    endDate: isoDate,
    archetype: archetypeSlugSchema,
    // Pour le budget, l'hébergement et le rythme proposés par l'IA (même limite que le partage du voyage).
    travelers: z.number().int().min(1).max(TRIP_MAX_TRAVELERS),
    preferences: tripPreferencesSchema.optional(),
    // Réservations reprises d'un document importé, vérifiées par le voyageur : gardées (cadenas), Biirbou construit autour.
    bookedItems: z
      .array(
        z.strictObject({
          day: isoDate,
          startTime: time,
          durationMinutes: duration.nullable().optional(),
          title: z.string().trim().min(1).max(120),
          category: z.enum(TRIP_ITEM_CATEGORIES),
        }),
      )
      .max(TRIP_IMPORT_MAX_ITEMS)
      .optional(),
    // Logements repris du document (une ligne par nuit) : enregistrés dans le bloc Logement de chaque journée.
    importedLodgings: z
      .array(tripLodgingSchema.extend({ day: isoDate }))
      .max(TRIP_MAX_DAYS)
      .optional(),
    // Ville où dort le voyageur chaque soir (lieu GeoNames, revérifié par le serveur) : ville du jour du voyage.
    importedDayPlaces: z
      .array(z.strictObject({ day: isoDate, placeId: z.number().int().positive() }))
      .max(TRIP_MAX_DAYS)
      .optional(),
    // Envies du voyageur pour Biirbou : donnée non fiable (filtrée et cadrée dans trip.service).
    instructions: z
      .string()
      .trim()
      .max(TRIP_INSTRUCTIONS_MAX)
      .transform((value) => value || undefined)
      .optional(),
    // « Reprendre ce voyage » (#85) : récit d'origine et lieux choisis (corrigés par le voyageur : non fiables).
    fromPost: z
      .strictObject({
        postId: postIdSchema,
        items: z.array(z.strictObject({ title: z.string().trim().min(1).max(120), category: z.enum(TRIP_ITEM_CATEGORIES) })).max(POST_EXTRACTION_MAX_ITEMS),
      })
      .optional(),
  })
  // Dates AAAA-MM-JJ : l'ordre des chaînes est chronologique.
  .refine((trip) => trip.endDate >= trip.startDate, { path: ["endDate"] })
  .refine((trip) => (trip.bookedItems ?? []).every((item) => item.day >= trip.startDate && item.day <= trip.endDate), { path: ["bookedItems"] })
  .refine((trip) => (trip.importedLodgings ?? []).every((item) => item.day >= trip.startDate && item.day <= trip.endDate), { path: ["importedLodgings"] })
  .refine((trip) => (trip.importedDayPlaces ?? []).every((item) => item.day >= trip.startDate && item.day <= trip.endDate), { path: ["importedDayPlaces"] });

export const updateTripSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(100),
    // Mémoire de Biirbou corrigée par le voyageur ; vide : effacée.
    memory: z
      .string()
      .trim()
      .max(TRIP_MEMORY_MAX)
      .transform((value) => value || null)
      .nullable(),
    // Envies pour Biirbou, ajoutées ou corrigées après la création : contexte de la discussion et des re-générations.
    instructions: z
      .string()
      .trim()
      .max(TRIP_INSTRUCTIONS_MAX)
      .transform((value) => value || null)
      .nullable(),
    // Bloc-notes du voyage (voyageurs uniquement) ; vide : effacé.
    notes: z
      .string()
      .trim()
      .max(TRIP_NOTES_MAX)
      .transform((value) => value || null)
      .nullable(),
    budgetTarget: euros.nullable(),
    budgetLodging: euros,
    budgetTransit: euros,
    budgetDining: euros,
    budgetActivities: euros,
  })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0);

// POST /api/v1/trips/[id]/pass : CGV acceptées et renonciation expresse au droit de rétractation (contenu numérique
// fourni dès le paiement), cases cochées par l'acheteur.
export const tripPassCheckoutSchema = z.strictObject({
  acceptSales: z.literal(true),
  waiveWithdrawal: z.literal(true),
});

// POST /api/v1/users/me/trip-passes/checkout : pass seul ou lot, rangés dans « mes pass » (mêmes consentements).
export const TRIP_PASS_PRODUCTS = ["single", "pack"] as const;
export const walletPassCheckoutSchema = tripPassCheckoutSchema.extend({ product: z.enum(TRIP_PASS_PRODUCTS) });

// Arrondi à 2 décimales (≈ 1 km) : jamais la position exacte, même si le navigateur l'envoie.
const coordinate = (limit: number) =>
  z
    .number()
    .min(-limit)
    .max(limit)
    .transform((value) => Math.round(value * 100) / 100);

// Contexte du moment, envoyé avec la question puis oublié (jamais enregistré) : heure de l'appareil ; pour « Que faire
// maintenant ? », position GPS arrondie ou lieu écrit à la main (l'un ou l'autre) et énergie ; pour « Adapter ma
// journée », motif de l'imprévu et jour concerné.
export const sendTripMessageSchema = z
  .strictObject({
    content: z.string().trim().min(2).max(TRIP_MESSAGE_MAX),
    // Heure de l'appareil avec son décalage (ex. 2026-11-02T14:05:00+09:00) : en voyage, l'heure locale du voyageur.
    clientTime: z.iso.datetime({ offset: true }).optional(),
    position: z.strictObject({ latitude: coordinate(90), longitude: coordinate(180) }).optional(),
    place: z.string().trim().min(2).max(TRIP_PLACE_MAX).optional(),
    energy: z.enum(TRIP_ENERGY_LEVELS).optional(),
    disruption: z.strictObject({ reason: z.enum(TRIP_DISRUPTIONS), day: isoDate }).optional(),
  })
  .refine((body) => !(body.position && body.place));
export type TripMessageContext = Omit<z.infer<typeof sendTripMessageSchema>, "content">;

export const answerTripSuggestionSchema = z.strictObject({
  accepted: z.boolean(),
});

const tripItemFields = {
  day: isoDate,
  startTime: time,
  // null : durée inconnue.
  durationMinutes: duration.nullable().optional(),
  title: z.string().trim().min(1).max(120),
  description: z
    .string()
    .trim()
    .max(500)
    .transform((value) => value || null),
  category: z.enum(TRIP_ITEM_CATEGORIES),
  // En extérieur (alerte météo) ; null : inconnu.
  outdoor: z.boolean().nullable().optional(),
};

export const createTripItemSchema = z.strictObject(tripItemFields);

// color : null rend la couleur de la catégorie.
export const updateTripItemSchema = z
  // pinned : « Garder cette activité » (Biirbou ne la modifie ni ne la supprime jamais).
  .strictObject({ ...tripItemFields, color: z.enum(TRIP_ITEM_COLORS).nullable(), pinned: z.boolean() })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0);

// PUT /api/v1/trips/[id]/items/[itemId]/note : note d'une activité ; vide : effacée.
export const tripItemNoteSchema = z.strictObject({
  note: z
    .string()
    .trim()
    .max(TRIP_ITEM_NOTE_MAX)
    .transform((value) => value || null),
});

// GET /api/v1/trips/current?day= : jour de l'appareil (en voyage, le jour local du voyageur).
export const currentTripQuerySchema = z.strictObject({ day: isoDate });

// GET /api/v1/trips/[id]/messages?before= : messages plus anciens que celui-ci (« Voir les messages précédents »).
export const tripMessagesQuerySchema = z.strictObject({ before: z.coerce.number().int().positive().max(2_147_483_647).optional() });

// GET /api/v1/trips/[id]/export/pdf?template=
export const tripPdfQuerySchema = z.strictObject({ template: z.enum(TRIP_PDF_TEMPLATES).default("classic") });

export const createTripTaskSchema = z.strictObject({
  label: z.string().trim().min(1).max(120),
});

export const updateTripTaskSchema = z
  .strictObject({
    label: z.string().trim().min(1).max(120),
    done: z.boolean(),
  })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0);

export type CreateTripInput = z.infer<typeof createTripSchema>;
export type TripDestinationInput = z.infer<typeof tripDestinationSchema>;
export type UpdateTripInput = z.infer<typeof updateTripSchema>;
export type CreateTripItemInput = z.infer<typeof createTripItemSchema>;
export type UpdateTripItemInput = z.infer<typeof updateTripItemSchema>;
export type UpdateTripTaskInput = z.infer<typeof updateTripTaskSchema>;
export type TripItemCategory = (typeof TRIP_ITEM_CATEGORIES)[number];
export type TripItemColor = (typeof TRIP_ITEM_COLORS)[number];
export type TripSuggestionAction = (typeof TRIP_SUGGESTION_ACTIONS)[number];
export type TripPdfTemplate = (typeof TRIP_PDF_TEMPLATES)[number];

// PUT /api/v1/trips/[id]/journal : écarts d'un membre au programme (finalize : fige son carnet).
export const TRIP_JOURNAL_MAX_ADDED = 60;
export const tripJournalSchema = z.strictObject({
  skipped: z.array(z.number().int().positive()).max(1000),
  added: z
    .array(z.strictObject({ day: isoDate, time, title: z.string().trim().min(1).max(120), category: z.enum(TRIP_ITEM_CATEGORIES) }))
    .max(TRIP_JOURNAL_MAX_ADDED),
  finalize: z.boolean(),
});
export type TripJournalInput = z.infer<typeof tripJournalSchema>;

// PUT /api/v1/trips/[id]/feedback : retour pour Biirbou, valeurs fixes uniquement (jamais de texte envoyé à l'IA).
export const TRIP_FEEDBACK_PACE = ["tooSlow", "right", "tooBusy"] as const;
export const TRIP_FEEDBACK_LIKED = ["culture", "experiences", "nature", "city", "offbeat", "classics"] as const;
export const TRIP_FEEDBACK_CHANGE = ["lessWalking", "moreActive", "cheaper", "comfier"] as const;
export const tripFeedbackSchema = z.strictObject({
  pace: z.enum(TRIP_FEEDBACK_PACE).nullable(),
  liked: z.array(z.enum(TRIP_FEEDBACK_LIKED)).max(TRIP_FEEDBACK_LIKED.length),
  change: z.array(z.enum(TRIP_FEEDBACK_CHANGE)).max(TRIP_FEEDBACK_CHANGE.length),
});
export type TripFeedback = z.infer<typeof tripFeedbackSchema>;

// PUT /api/v1/trips/[id]/story : « Raconter mon voyage », moments forts (activités de ce voyage) et mise en page.
// Mêmes mises en page que l'éditeur de récit (RichTextEditor) : mêmes valeurs que la contrainte de trip_story.layout.
export const STORY_LAYOUTS = ["dayByDay", "highlights", "practical"] as const;
export type StoryLayout = (typeof STORY_LAYOUTS)[number];
export const TRIP_STORY_MAX_HIGHLIGHTS = 5;
export const TRIP_STORY_OPINION_MAX = 140;
export const TRIP_STORY_MESSAGE_MAX = 500;
export const tripStorySchema = z.strictObject({
  highlights: z
    .array(
      z.strictObject({
        itemId: z.number().int().positive(),
        rating: z.number().int().min(1).max(5),
        opinion: z.string().trim().max(TRIP_STORY_OPINION_MAX),
      }),
    )
    .max(TRIP_STORY_MAX_HIGHLIGHTS),
  message: z.string().trim().max(TRIP_STORY_MESSAGE_MAX),
  layout: z.enum(STORY_LAYOUTS),
});
export type TripStoryInput = z.infer<typeof tripStorySchema>;

// POST /api/v1/trips/[id]/export/souvenir (multipart) : photos réduites par le navigateur (JPEG), jamais stockées. Le
// total reste sous la limite du proxy (proxyClientMaxBodySize, next.config.ts).
export const SOUVENIR_MAX_PHOTOS = 20;
export const SOUVENIR_PHOTO_MAX_BYTES = 750 * 1024;
// Jour de chaque photo (même ordre que les fichiers) ; "" : page Souvenirs.
export const souvenirPhotoDaysSchema = z.array(z.union([isoDate, z.literal("")])).max(SOUVENIR_MAX_PHOTOS);
