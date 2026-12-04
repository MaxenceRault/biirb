import { withLocale } from "@/server/locale";
import { clearNotificationsController, listNotificationsController } from "@/server/controllers/notification.controller";

export const GET = withLocale(listNotificationsController);
export const DELETE = withLocale(clearNotificationsController);
