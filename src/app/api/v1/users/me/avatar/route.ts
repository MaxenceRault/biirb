import { withLocale } from "@/server/locale";
import { avatarController } from "@/server/controllers/user.controller";

export const PUT = withLocale(avatarController(true));
export const DELETE = withLocale(avatarController(false));
