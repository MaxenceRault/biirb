import { withLocale } from "@/server/locale";
import { getTripWeatherController } from "@/server/controllers/trip.controller";

export const GET = withLocale(getTripWeatherController);
