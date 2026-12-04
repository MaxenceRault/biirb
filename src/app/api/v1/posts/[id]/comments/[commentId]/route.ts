import { withLocale } from "@/server/locale";
import { deleteCommentController } from "@/server/controllers/comment.controller";

export const DELETE = withLocale(deleteCommentController);
