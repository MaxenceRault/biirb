import { withLocale } from "@/server/locale";
import { getSettingsController, updateSettingsController } from "@/server/controllers/admin.controller";

export const GET = withLocale(getSettingsController);
export const PATCH = withLocale(updateSettingsController);
