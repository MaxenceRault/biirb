import { withLocale } from "@/server/locale";
import { deleteBannedWordController } from "@/server/controllers/admin.controller";

export const DELETE = withLocale(deleteBannedWordController);
