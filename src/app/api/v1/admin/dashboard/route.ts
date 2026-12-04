import { withLocale } from "@/server/locale";
import { dashboardController } from "@/server/controllers/admin.controller";

export const GET = withLocale(dashboardController);
