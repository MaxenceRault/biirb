import { withLocale } from "@/server/locale";
import { supportBoardController } from "@/server/controllers/admin.controller";

export const GET = withLocale(supportBoardController);
