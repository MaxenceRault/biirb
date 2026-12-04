import { withLocale } from "@/server/locale";
import { joinTripController } from "@/server/controllers/trip-share.controller";

export const POST = withLocale(joinTripController);
