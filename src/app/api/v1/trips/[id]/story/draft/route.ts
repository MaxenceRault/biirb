import { withLocale } from "@/server/locale";
import { draftTripStoryController } from "@/server/controllers/trip.controller";

export const POST = withLocale(draftTripStoryController);
