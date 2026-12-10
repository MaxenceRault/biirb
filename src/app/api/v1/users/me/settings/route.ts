import { withLocale } from "@/server/locale";
import { updateSettingsController } from "@/server/controllers/user.controller";

export const PATCH = withLocale(updateSettingsController);
