import { withLocale } from "@/server/locale";
import { listUsersController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listUsersController);
