// The page strings on the shared i18n module; the language follows the suite's EN/NL switch.
import { appI18n } from "/shared/js/i18n-app.mjs";
import { STRINGS } from "./i18n-strings.mjs";

export const { t, locale } = appI18n(STRINGS);
