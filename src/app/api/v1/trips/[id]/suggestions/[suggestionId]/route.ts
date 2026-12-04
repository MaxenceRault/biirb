import { withLocale } from "@/server/locale";
import { answerTripSuggestionController } from "@/server/controllers/trip.controller";

export const PATCH = withLocale(answerTripSuggestionController);
