import { withLocale } from "@/server/locale";
import { deleteParticipantController, updateParticipantController } from "@/server/controllers/trip-expense.controller";

export const PATCH = withLocale(updateParticipantController);
export const DELETE = withLocale(deleteParticipantController);
