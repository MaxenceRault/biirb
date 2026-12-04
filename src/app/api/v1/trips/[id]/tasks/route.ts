import { withLocale } from "@/server/locale";
import { createTripTaskController } from "@/server/controllers/trip.controller";

export const POST = withLocale(createTripTaskController);
