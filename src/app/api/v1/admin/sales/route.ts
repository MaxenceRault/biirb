import { withLocale } from "@/server/locale";
import { salesController } from "@/server/controllers/admin.controller";

export const GET = withLocale(salesController);
