import { withLocale } from "@/server/locale";
import { recordPostViewController } from "@/server/controllers/creator.controller";

export const POST = withLocale(recordPostViewController);
