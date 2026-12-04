import { withLocale } from "@/server/locale";
import { removeTripLodgingController, setTripLodgingController } from "@/server/controllers/trip.controller";

export const PUT = withLocale(setTripLodgingController);
export const DELETE = withLocale(removeTripLodgingController);
