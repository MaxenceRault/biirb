import { withLocale } from "@/server/locale";
import { tripFromPostController } from "@/server/controllers/trip.controller";

export const POST = withLocale(tripFromPostController);
