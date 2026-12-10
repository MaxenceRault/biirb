import { withLocale } from "@/server/locale";
import { signOutEverywhereController } from "@/server/controllers/user.controller";

export const DELETE = withLocale(signOutEverywhereController);
