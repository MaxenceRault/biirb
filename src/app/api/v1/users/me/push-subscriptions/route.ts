import { withLocale } from "@/server/locale";
import { subscribePushController, unsubscribePushController } from "@/server/controllers/notification.controller";

export const POST = withLocale(subscribePushController);
export const DELETE = withLocale(unsubscribePushController);
