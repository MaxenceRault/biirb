import { withLocale } from "@/server/locale";
import { refreshController } from "@/server/controllers/auth.controller";

export const POST = withLocale(refreshController);
