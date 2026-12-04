import { withLocale } from "@/server/locale";
import { undoTripPlanController } from "@/server/controllers/trip.controller";

export const POST = withLocale(undoTripPlanController);
