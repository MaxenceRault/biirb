import { withLocale } from "@/server/locale";
import { createTripController, listTripsController } from "@/server/controllers/trip.controller";

export const GET = withLocale(listTripsController);
// Gemini : jusqu'à ~1 min pour un voyage d'un mois.
export const maxDuration = 120;
export const POST = withLocale(createTripController);
