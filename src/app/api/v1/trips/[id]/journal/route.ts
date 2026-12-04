import { withLocale } from "@/server/locale";
import { saveTripJournalController } from "@/server/controllers/trip.controller";

export const PUT = withLocale(saveTripJournalController);
