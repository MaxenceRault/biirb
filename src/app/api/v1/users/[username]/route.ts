import { withLocale } from "@/server/locale";
import { getPublicProfileController } from "@/server/controllers/user.controller";

export const GET = withLocale(getPublicProfileController);
