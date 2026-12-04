import { withLocale } from "@/server/locale";
import { updateTicketController } from "@/server/controllers/admin.controller";

export const PATCH = withLocale(updateTicketController);
