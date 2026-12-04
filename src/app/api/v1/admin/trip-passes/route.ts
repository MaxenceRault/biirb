import { withLocale } from "@/server/locale";
import { grantTripPassController, listTripPassesController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listTripPassesController);
export const POST = withLocale(grantTripPassController);
