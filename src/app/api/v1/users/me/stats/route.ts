import { withLocale } from "@/server/locale";
import { getMyStatsController } from "@/server/controllers/creator.controller";

export const GET = withLocale(getMyStatsController);
