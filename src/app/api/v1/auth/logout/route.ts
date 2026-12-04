import { withLocale } from "@/server/locale";
import { logoutController } from "@/server/controllers/auth.controller";

export const POST = withLocale(logoutController);
