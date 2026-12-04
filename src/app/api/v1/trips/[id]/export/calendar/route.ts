import { withLocale } from "@/server/locale";
import { exportTripCalendarController } from "@/server/controllers/trip.controller";

export const GET = withLocale(exportTripCalendarController);
