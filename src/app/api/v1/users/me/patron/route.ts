import { withLocale } from "@/server/locale";
import { getPatronController } from "@/server/controllers/patron.controller";

export const GET = withLocale(getPatronController);
