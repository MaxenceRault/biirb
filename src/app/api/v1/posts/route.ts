import { withLocale } from "@/server/locale";
import { createPostController, getFeedController } from "@/server/controllers/post.controller";

export const GET = withLocale(getFeedController);
export const POST = withLocale(createPostController);
