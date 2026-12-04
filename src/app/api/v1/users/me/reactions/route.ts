import { withLocale } from "@/server/locale";
import { getViewerReactionsController } from "@/server/controllers/reaction.controller";

export const GET = withLocale(getViewerReactionsController);
