import { withLocale } from "@/server/locale";
import { getReactionsController } from "@/server/controllers/reaction.controller";

export const GET = withLocale(getReactionsController);
