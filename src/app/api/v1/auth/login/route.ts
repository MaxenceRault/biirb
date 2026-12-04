import { withLocale } from "@/server/locale";
import { loginController } from "@/server/controllers/auth.controller";

export const POST = withLocale(loginController);
