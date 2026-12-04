import { withLocale } from "@/server/locale";
import { saveTripFeedbackController } from "@/server/controllers/trip.controller";

export const PUT = withLocale(saveTripFeedbackController);
