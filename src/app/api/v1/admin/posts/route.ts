import { withLocale } from "@/server/locale";
import { listPostsController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listPostsController);
