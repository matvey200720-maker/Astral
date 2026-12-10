// Отказы главного процесса на странице «Графика» и итог «везде», когда записались не все файлы
// (журнал игрока 09.12.2026: «Только чтение» на settings.xml, EPERM пятнадцать раз подряд).
//
// Главный процесс говорит по-русски и называет файл в самой фразе (`apps/desktop/src/settings-file-guard.js`):
// до окна доходит только текст, поэтому перевод — шаблоном словаря со вставкой `{0}`
// (`locales/ui-text/zone-settings-readonly-0912.js`), а не по коду ошибки.
import { sanitizeDesktopErrorMessage } from "../../api.js";
import { ownUiText, tr, trAny } from "../../locales/ui.js";
import { trFill } from "../../locales/tr-fill.js";

const EDITION_NAMES = { Legacy: "GTA V Legacy", Enhanced: "GTA V Enhanced" };

const worded = (text) => trAny(text) || text;

/** Отказ главного процесса — на языке окна; фраза, которой нет в словаре, остаётся как есть (русской). */
export function graphicsRefusalText(error) {
  return ownUiText(worded(sanitizeDesktopErrorMessage(error)));
}

/**
 * Ответ «везде» записан не во все файлы: где встало и почему не встало в остальных. `null` — всё встало
 * (или отказал один профиль Majestic: его фраза у страницы своя, `copy.majesticFailed`).
 *
 * `kind` — "apply" или "restore"; `majesticFailed` — готовая фраза страницы про профиль Majestic, если он отказал тоже.
 */
export function graphicsPartialText(answer, kind, majesticFailed = "") {
  const failed = Array.isArray(answer?.failed) ? answer.failed : [];
  if (!failed.length) return null;
  const majestic = answer?.majestic;
  const majesticRefused =
    Boolean(majestic) &&
    (majestic.applied === false || majestic.restored === false);
  const done = [
    ...(Array.isArray(answer?.editions) ? answer.editions : []).map(
      (edition) => EDITION_NAMES[edition] || edition,
    ),
    ...(majestic && !majesticRefused ? [tr("профиль Majestic")] : []),
  ];
  const reasons = [
    ...new Set(
      failed.map((item) => worded(String(item?.message || ""))).filter(Boolean),
    ),
  ];
  if (majesticRefused && majesticFailed) reasons.push(majesticFailed);
  const template =
    kind === "restore"
      ? "Графика возвращена в {0}, но не везде. {1}"
      : "Графика записана в {0}, но не везде. {1}";
  return ownUiText(trFill(template, done.join(", "), reasons.join(" ")));
}
