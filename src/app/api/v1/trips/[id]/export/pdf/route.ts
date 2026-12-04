import { withLocale } from "@/server/locale";
import { exportTripPdfController } from "@/server/controllers/trip.controller";

export const GET = withLocale(exportTripPdfController);
