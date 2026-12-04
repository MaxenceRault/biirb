import { withLocale } from "@/server/locale";
import { getForYouController } from "@/server/controllers/user.controller";

export const GET = withLocale(getForYouController);
