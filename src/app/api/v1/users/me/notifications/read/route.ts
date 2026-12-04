import { withLocale } from "@/server/locale";
import { readNotificationsController } from "@/server/controllers/notification.controller";

export const POST = withLocale(readNotificationsController);
