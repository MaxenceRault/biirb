import { withLocale } from "@/server/locale";
import { createInviteLinkController } from "@/server/controllers/trip-share.controller";

export const POST = withLocale(createInviteLinkController);
