import { withLocale } from "@/server/locale";
import { getCurrentTripController } from "@/server/controllers/trip.controller";

export const GET = withLocale(getCurrentTripController);
