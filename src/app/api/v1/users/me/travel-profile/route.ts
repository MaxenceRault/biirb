import { withLocale } from "@/server/locale";
import { getTravelProfileController, saveTravelProfileController } from "@/server/controllers/user.controller";

export const GET = withLocale(getTravelProfileController);
export const PUT = withLocale(saveTravelProfileController);
