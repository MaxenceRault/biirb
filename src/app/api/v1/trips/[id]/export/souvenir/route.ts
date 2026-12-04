import { withLocale } from "@/server/locale";
import { exportTripSouvenirController } from "@/server/controllers/trip.controller";

export const POST = withLocale(exportTripSouvenirController);
