import { withLocale } from "@/server/locale";
import { listReportsController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listReportsController);
