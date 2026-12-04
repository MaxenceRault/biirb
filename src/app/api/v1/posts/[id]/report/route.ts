import { withLocale } from "@/server/locale";
import { reportPostController } from "@/server/controllers/report.controller";

export const POST = withLocale(reportPostController);
