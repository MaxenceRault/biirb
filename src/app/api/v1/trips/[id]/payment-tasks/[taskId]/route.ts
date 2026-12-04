import { withLocale } from "@/server/locale";
import { deletePaymentTaskController, updatePaymentTaskController } from "@/server/controllers/trip-expense.controller";

export const PATCH = withLocale(updatePaymentTaskController);
export const DELETE = withLocale(deletePaymentTaskController);
