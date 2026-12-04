import { withLocale } from "@/server/locale";
import { saveTripStoryController } from "@/server/controllers/trip.controller";

export const PUT = withLocale(saveTripStoryController);
