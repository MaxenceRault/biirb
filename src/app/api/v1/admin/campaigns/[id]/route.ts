import { withLocale } from "@/server/locale";
import { stopCampaignController } from "@/server/controllers/admin.controller";

export const DELETE = withLocale(stopCampaignController);
