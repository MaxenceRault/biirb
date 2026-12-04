import { withLocale } from "@/server/locale";
import { reactionController } from "@/server/controllers/reaction.controller";

export const PUT = withLocale(reactionController("like", true));
export const DELETE = withLocale(reactionController("like", false));
