import { withLocale } from "@/server/locale";
import { listTicketsController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listTicketsController);
