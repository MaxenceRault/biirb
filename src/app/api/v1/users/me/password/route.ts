import { withLocale } from "@/server/locale";
import { changePasswordController } from "@/server/controllers/user.controller";

export const PUT = withLocale(changePasswordController);
