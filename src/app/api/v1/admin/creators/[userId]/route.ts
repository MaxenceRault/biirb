import { withLocale } from "@/server/locale";
import { removeCreatorController } from "@/server/controllers/admin.controller";

export const DELETE = withLocale(removeCreatorController);
