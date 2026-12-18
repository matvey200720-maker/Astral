/*
 * Одна строка под местами: сколько работ мастерской лежит наборами рядом с дополнением («Работы из мастерской в игре:
 * N») и, если часть не вошла, почему. Наборы собираются при «Подключить» и «Обновить» и после записи работы в игру
 * (круг C9, `apps/desktop/src/astral-live-works.js`); кнопки у строки нет.
 */

import { tr, useTr } from "../../locales/ui.js";

/* Причина `reasons` из итога сборки → слово в скобках. Остальное (картинку не удалось записать) — «не удалось прочитать». */
const LIMIT_REASONS = ["budget", "too-big"];

export default function AstralWorksLine({ works }) {
  useTr();
  if (!works) return null;
  const limited = LIMIT_REASONS.reduce(
    (sum, key) => sum + (works.reasons?.[key] ?? 0),
    0,
  );
  const failed = Math.max(0, (works.skipped ?? 0) - limited);
  return (
    <>
      <p className="astral-hint astral-works" role="status">
        {tr("Работы из мастерской в игре: {0}").replace(
          "{0}",
          String(works.works ?? 0),
        )}
      </p>
      {limited > 0 ? (
        <p className="astral-note is-warning">
          {tr("Не вошло: {0} (лимит диска)").replace("{0}", String(limited))}
        </p>
      ) : null}
      {failed > 0 ? (
        <p className="astral-note is-warning">
          {tr("Не вошло: {0} (не удалось прочитать)").replace(
            "{0}",
            String(failed),
          )}
        </p>
      ) : null}
    </>
  );
}
