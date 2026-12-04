import { withLocale } from "@/server/locale";
import { createSettlementController } from "@/server/controllers/trip-expense.controller";

export const POST = withLocale(createSettlementController);
