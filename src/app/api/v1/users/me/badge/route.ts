import { withLocale } from "@/server/locale";
import { getMyBadgesController, setMyBadgeController } from "@/server/controllers/user.controller";

export const GET = withLocale(getMyBadgesController);
export const PUT = withLocale(setMyBadgeController);
