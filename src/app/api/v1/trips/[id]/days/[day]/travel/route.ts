import { withLocale } from "@/server/locale";
import { getDayTravelController } from "@/server/controllers/trip.controller";

export const GET = withLocale(getDayTravelController);
