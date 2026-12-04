import { withLocale } from "@/server/locale";
import { createPaymentTaskController } from "@/server/controllers/trip-expense.controller";

export const POST = withLocale(createPaymentTaskController);
