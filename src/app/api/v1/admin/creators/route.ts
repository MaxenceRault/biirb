import { withLocale } from "@/server/locale";
import { listCreatorsController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listCreatorsController);
