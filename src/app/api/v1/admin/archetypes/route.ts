import { withLocale } from "@/server/locale";
import { createArchetypeController, listArchetypesController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listArchetypesController);
export const POST = withLocale(createArchetypeController);
