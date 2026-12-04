import { withLocale } from "@/server/locale";
import { createCommentController, listCommentsController } from "@/server/controllers/comment.controller";

export const GET = withLocale(listCommentsController);
export const POST = withLocale(createCommentController);
