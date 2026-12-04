import { withLocale } from "@/server/locale";
import { getTripSharingController, inviteMemberController } from "@/server/controllers/trip-share.controller";

export const GET = withLocale(getTripSharingController);
export const POST = withLocale(inviteMemberController);
