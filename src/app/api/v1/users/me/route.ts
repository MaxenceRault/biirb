import { withLocale } from "@/server/locale";
import { deleteMeController, getMeController, updateMeController } from "@/server/controllers/user.controller";

export const GET = withLocale(getMeController);
export const PATCH = withLocale(updateMeController);
export const DELETE = withLocale(deleteMeController);
