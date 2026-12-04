import { withLocale } from "@/server/locale";
import { startWalletPassCheckoutController } from "@/server/controllers/trip-pass.controller";

export const POST = withLocale(startWalletPassCheckoutController);
