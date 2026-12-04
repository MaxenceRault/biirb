import { withLocale } from "@/server/locale";
import { resetPasswordController } from "@/server/controllers/auth.controller";

export const POST = withLocale(resetPasswordController);
