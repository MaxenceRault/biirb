import { withLocale } from "@/server/locale";
import { listActionsController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listActionsController);
