import { withLocale } from "@/server/locale";
import { revokeInvitationController } from "@/server/controllers/trip-share.controller";

export const DELETE = withLocale(revokeInvitationController);
