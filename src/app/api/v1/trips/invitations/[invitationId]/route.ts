import { withLocale } from "@/server/locale";
import { answerInvitationController } from "@/server/controllers/trip-share.controller";

export const PATCH = withLocale(answerInvitationController);
