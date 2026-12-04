import { withLocale } from "@/server/locale";
import { createBannedWordController, listBannedWordsController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listBannedWordsController);
export const POST = withLocale(createBannedWordController);
