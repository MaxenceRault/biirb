import { withLocale } from "@/server/locale";
import { activateTripPassController } from "@/server/controllers/trip.controller";

export const POST = withLocale(activateTripPassController);
