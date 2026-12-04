import { withLocale } from "@/server/locale";
import { createExpenseController, getLedgerController } from "@/server/controllers/trip-expense.controller";

export const GET = withLocale(getLedgerController);
export const POST = withLocale(createExpenseController);
