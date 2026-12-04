import { withLocale } from "@/server/locale";
import { setTripItemNoteController } from "@/server/controllers/trip.controller";

export const PUT = withLocale(setTripItemNoteController);
