import { withLocale } from "@/server/locale";
import { locationsController } from "@/server/controllers/location.controller";

export const GET = withLocale(locationsController);
