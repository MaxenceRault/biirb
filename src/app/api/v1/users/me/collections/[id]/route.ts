import { withLocale } from "@/server/locale";
import { deleteCollectionController } from "@/server/controllers/collection.controller";

export const DELETE = withLocale(deleteCollectionController);
