import { withLocale } from "@/server/locale";
import { forgotPasswordController } from "@/server/controllers/auth.controller";

export const POST = withLocale(forgotPasswordController);
