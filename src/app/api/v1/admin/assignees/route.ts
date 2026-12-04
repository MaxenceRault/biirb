import { withLocale } from "@/server/locale";
import { listAssigneesController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listAssigneesController);
