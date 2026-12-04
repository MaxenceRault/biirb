import { withLocale } from "@/server/locale";
import { requestCreatorController } from "@/server/controllers/creator.controller";

export const POST = withLocale(requestCreatorController);
