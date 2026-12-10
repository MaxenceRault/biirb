import { withLocale } from "@/server/locale";
import { exportMyDataController } from "@/server/controllers/user.controller";

export const GET = withLocale(exportMyDataController);
