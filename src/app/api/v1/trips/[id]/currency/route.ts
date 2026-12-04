import { withLocale } from "@/server/locale";
import { updateCurrencyController } from "@/server/controllers/trip-expense.controller";

export const PUT = withLocale(updateCurrencyController);
