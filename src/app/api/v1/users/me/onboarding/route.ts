import { withLocale } from "@/server/locale";
import { getOnboardingController, skipOnboardingController } from "@/server/controllers/user.controller";

export const GET = withLocale(getOnboardingController);
export const POST = withLocale(skipOnboardingController);
