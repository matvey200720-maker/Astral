/*
 * Числа окна Вайнвуда на языке интерфейса (3.12.2026): запятая в ru, uk, de, pl и fr, точка в en; один знак после запятой.
 */
import { currentUiLanguage } from "../../../locales/ui.js";

const formats = new Map();

export function vinewoodNumber(value) {
  const language = currentUiLanguage();
  if (!formats.has(language))
    formats.set(
      language,
      new Intl.NumberFormat(language, { maximumFractionDigits: 1 }),
    );
  return formats.get(language).format(Number(value) || 0);
}
