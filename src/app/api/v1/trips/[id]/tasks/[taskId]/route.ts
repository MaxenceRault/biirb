import { withLocale } from "@/server/locale";
import { deleteTripTaskController, updateTripTaskController } from "@/server/controllers/trip.controller";

export const PATCH = withLocale(updateTripTaskController);
export const DELETE = withLocale(deleteTripTaskController);
