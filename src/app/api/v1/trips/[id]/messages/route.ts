import { withLocale } from "@/server/locale";
import { listTripMessagesController, sendTripMessageController } from "@/server/controllers/trip.controller";

export const maxDuration = 60;
export const GET = withLocale(listTripMessagesController);
export const POST = withLocale(sendTripMessageController);
