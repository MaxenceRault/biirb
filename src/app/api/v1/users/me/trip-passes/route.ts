import { withLocale } from "@/server/locale";
import { getMyTripPassesController } from "@/server/controllers/trip-pass.controller";

export const GET = withLocale(getMyTripPassesController);
