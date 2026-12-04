import { withLocale } from "@/server/locale";
import { setMyTripPreferencesController } from "@/server/controllers/trip.controller";

export const PUT = withLocale(setMyTripPreferencesController);
