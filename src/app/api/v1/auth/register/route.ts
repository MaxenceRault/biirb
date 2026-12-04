import { withLocale } from "@/server/locale";
import { registerController } from "@/server/controllers/auth.controller";

export const POST = withLocale(registerController);
