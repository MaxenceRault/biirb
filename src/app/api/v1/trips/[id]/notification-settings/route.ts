import { withLocale } from "@/server/locale";
import { getTripNotificationSettingsController, updateTripNotificationSettingsController } from "@/server/controllers/notification.controller";

export const GET = withLocale(getTripNotificationSettingsController);
export const PUT = withLocale(updateTripNotificationSettingsController);
