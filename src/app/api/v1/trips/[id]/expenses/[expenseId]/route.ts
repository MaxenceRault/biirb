import { withLocale } from "@/server/locale";
import { deleteExpenseController, updateExpenseController } from "@/server/controllers/trip-expense.controller";

export const PUT = withLocale(updateExpenseController);
export const DELETE = withLocale(deleteExpenseController);
