import { withLocale } from "@/server/locale";
import { removeMemberController, updateMemberController } from "@/server/controllers/trip-share.controller";

export const PATCH = withLocale(updateMemberController);
export const DELETE = withLocale(removeMemberController);
