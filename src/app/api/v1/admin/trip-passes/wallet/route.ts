import { withLocale } from "@/server/locale";
import { giftWalletPassesController } from "@/server/controllers/admin.controller";

export const POST = withLocale(giftWalletPassesController);
