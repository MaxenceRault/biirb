import { withLocale } from "@/server/locale";
import { voteSuggestionController } from "@/server/controllers/trip.controller";

export const PUT = withLocale(voteSuggestionController);
export const DELETE = withLocale(voteSuggestionController);
