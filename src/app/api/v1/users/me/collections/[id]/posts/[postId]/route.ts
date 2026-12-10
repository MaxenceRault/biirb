import { withLocale } from "@/server/locale";
import { collectionPostController } from "@/server/controllers/collection.controller";

export const PUT = withLocale(collectionPostController(true));
export const DELETE = withLocale(collectionPostController(false));
