import { withLocale } from "@/server/locale";
import { updateArchetypeController } from "@/server/controllers/admin.controller";

export const PATCH = withLocale(updateArchetypeController);
