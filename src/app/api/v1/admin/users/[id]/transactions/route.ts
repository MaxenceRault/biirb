import { withLocale } from "@/server/locale";
import { userTransactionsController } from "@/server/controllers/admin.controller";

export const GET = withLocale(userTransactionsController);
