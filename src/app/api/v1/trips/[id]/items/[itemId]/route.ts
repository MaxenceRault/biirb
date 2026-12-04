import { withLocale } from "@/server/locale";
import { deleteTripItemController, updateTripItemController } from "@/server/controllers/trip.controller";

export const PATCH = withLocale(updateTripItemController);
export const DELETE = withLocale(deleteTripItemController);
