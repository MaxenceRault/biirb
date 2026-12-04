import { withLocale } from "@/server/locale";
import { deleteUserController, updateUserController } from "@/server/controllers/admin.controller";

export const PATCH = withLocale(updateUserController);
export const DELETE = withLocale(deleteUserController);
