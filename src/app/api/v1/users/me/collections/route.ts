import { withLocale } from "@/server/locale";
import { createCollectionController, listCollectionsController } from "@/server/controllers/collection.controller";

export const GET = withLocale(listCollectionsController);
export const POST = withLocale(createCollectionController);
