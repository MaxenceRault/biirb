import { withLocale } from "@/server/locale";
import { importTripController } from "@/server/controllers/trip.controller";

export const POST = withLocale(importTripController);
