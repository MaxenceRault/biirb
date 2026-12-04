import { withLocale } from "@/server/locale";
import { createTripItemController } from "@/server/controllers/trip.controller";

export const POST = withLocale(createTripItemController);
