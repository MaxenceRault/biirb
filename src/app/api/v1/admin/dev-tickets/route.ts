import { withLocale } from "@/server/locale";
import { createDevTicketController, listDevTicketsController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listDevTicketsController);
export const POST = withLocale(createDevTicketController);
