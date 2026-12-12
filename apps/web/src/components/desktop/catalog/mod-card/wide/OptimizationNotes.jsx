import { Check, Gauge } from "../../../../ui/icons.jsx";
import { tr } from "../../../../../locales/ui.js";
import { optimizationPoints } from "../../../../../features/catalog/optimization-points.js";

/*
 * Что оптимизация меняет — на слайде карточки редукса (12.12.2026, слово владельца: «надо как-то понятнее и приятнее сделать карточку оптимизации»).
 * Без своей картинки (`PartSign`) на слайде стоит эта панель: заголовок, метка прироста и короткий список, что меняется в игре. Со своей картинкой (слово владельца
 * 11.12.2026: «фоткой, как сейчас, если она есть») картинка остаётся, а список — лентой снизу (`is-band`). Строки — `optimization-points.js`.
 */

export default function OptimizationNotes({ part, language, band = false }) {
  const found = optimizationPoints(part, language);
  if (!found) return null;
  const { points, more, fps } = found;
  return (
    <section className={`xw-opt${band ? " is-band" : ""}`} aria-label={tr("Что меняет оптимизация")}>
      <header className="xw-opt-head">
        <span className="xw-opt-mark" aria-hidden="true">
          <Gauge weight="regular" />
        </span>
        <span className="xw-opt-title" data-audit-ignore="caps">{tr("Что меняет оптимизация")}</span>
        {fps && <span className="xw-opt-fps">{fps}</span>}
      </header>
      <ul className="xw-opt-list">
        {points.map((text) => (
          <li key={text} className="xw-opt-point">
            <span className="xw-opt-tick" aria-hidden="true">
              <Check weight="bold" />
            </span>
            <span className="xw-opt-text">{text}</span>
          </li>
        ))}
        {more > 0 && <li className="xw-opt-more">{tr("и ещё {count}").replace("{count}", String(more))}</li>}
      </ul>
    </section>
  );
}
