import { withLocale } from "@/server/locale";
import { createTicketController, listMyTicketsController } from "@/server/controllers/ticket.controller";

export const GET = withLocale(listMyTicketsController);
export const POST = withLocale(createTicketController);
