import { withLocale } from "@/server/locale";
import { accountDeletionPreviewController } from "@/server/controllers/user.controller";

export const GET = withLocale(accountDeletionPreviewController);
