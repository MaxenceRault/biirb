import { withLocale } from "@/server/locale";
import { startTripPassCheckoutController } from "@/server/controllers/trip.controller";

export const POST = withLocale(startTripPassCheckoutController);
