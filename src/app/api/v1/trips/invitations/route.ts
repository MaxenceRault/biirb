import { withLocale } from "@/server/locale";
import { listMyInvitationsController } from "@/server/controllers/trip-share.controller";

export const GET = withLocale(listMyInvitationsController);
