import { withLocale } from "@/server/locale";
import { acceptMessageSuggestionsController } from "@/server/controllers/trip.controller";

export const POST = withLocale(acceptMessageSuggestionsController);
