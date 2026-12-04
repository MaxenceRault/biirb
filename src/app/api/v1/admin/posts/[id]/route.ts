import { withLocale } from "@/server/locale";
import { deletePostController, updatePostController } from "@/server/controllers/admin.controller";

export const PATCH = withLocale(updatePostController);
export const DELETE = withLocale(deletePostController);
