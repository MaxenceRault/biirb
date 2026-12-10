import { withLocale } from "@/server/locale";
import { deleteNotificationController } from "@/server/controllers/notification.controller";

export const DELETE = withLocale(deleteNotificationController);
