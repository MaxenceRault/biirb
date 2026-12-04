import { withLocale } from "@/server/locale";
import { revokeTripPassController } from "@/server/controllers/admin.controller";

export const DELETE = withLocale(revokeTripPassController);
