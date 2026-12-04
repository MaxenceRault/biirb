import { withLocale } from "@/server/locale";
import { closeReportsController } from "@/server/controllers/admin.controller";

export const PATCH = withLocale(closeReportsController);
