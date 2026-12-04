import { withLocale } from "@/server/locale";
import { deleteDevTicketController, updateDevTicketController } from "@/server/controllers/admin.controller";

export const PATCH = withLocale(updateDevTicketController);
export const DELETE = withLocale(deleteDevTicketController);
