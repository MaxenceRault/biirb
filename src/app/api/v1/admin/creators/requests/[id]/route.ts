import { withLocale } from "@/server/locale";
import { decideCreatorController } from "@/server/controllers/admin.controller";

export const PATCH = withLocale(decideCreatorController);
