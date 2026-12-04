import { withLocale } from "@/server/locale";
import { createCampaignController, listCampaignsController } from "@/server/controllers/admin.controller";

export const GET = withLocale(listCampaignsController);
export const POST = withLocale(createCampaignController);
