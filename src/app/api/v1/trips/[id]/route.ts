import { withLocale } from "@/server/locale";
import { deleteTripController, getTripController, updateTripController } from "@/server/controllers/trip.controller";

export const GET = withLocale(getTripController);
export const PATCH = withLocale(updateTripController);
export const DELETE = withLocale(deleteTripController);
