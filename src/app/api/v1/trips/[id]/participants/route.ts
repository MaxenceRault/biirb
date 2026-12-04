import { withLocale } from "@/server/locale";
import { createParticipantController } from "@/server/controllers/trip-expense.controller";

export const POST = withLocale(createParticipantController);
