import { withLocale } from "@/server/locale";
import { setMyLocaleController } from "@/server/controllers/user.controller";

export const PUT = withLocale(setMyLocaleController);
