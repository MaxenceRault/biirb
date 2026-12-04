import { withLocale } from "@/server/locale";
import { buyMeACoffeeWebhookController } from "@/server/controllers/patron.controller";

export const POST = withLocale(buyMeACoffeeWebhookController);
