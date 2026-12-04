import { withLocale } from "@/server/locale";
import { reopenTripJournalController } from "@/server/controllers/trip.controller";

export const POST = withLocale(reopenTripJournalController);
