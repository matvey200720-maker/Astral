import { Fragment, useLayoutEffect, useRef } from "react";
import Button from "../../components/ui/Button.jsx";
import SegmentedControl from "../../components/ui/SegmentedControl.jsx";
import { ArrowCounterClockwise } from "../../components/ui/icons.jsx";
import { tr } from "../../locales/ui.js";

/*
 * Панель выбора живой петли эффекта (трассер, попадания, килл) — строка под картинкой, а не на ней (владелец 17.12.2026 выбрал вид A из трёх: «строка под кадром,
 * кадр чистый»). Ставит её `FxLoopStage` под местом картинки; стили — `effects-studio.css` («Строка выбора под кадром»).
 *
 * Группы — оружие, зона, расстояние, ракурс (`groups`: `{ id, label, options, value, onChange }`), органы хозяина (`extra`, экранные попадания) — впереди,
 * «Повторить выстрел» (↺) — последним. Лёгкие сегменты без общей подложки, выбранный — светлым. Группы делит тонкая черта; когда строка переносится, черта у того,
 * кто начал новый ряд, прячется (`data-line-break`, место за ней остаётся — перенос от этого не меняется): висящих черт в конце и в начале ряда нет.
 */

/**
 * Прячет черту перед органом, который начал новый ряд. Новый ряд — орган ниже нижнего края предыдущего: органы одного ряда выровнены по середине и по верху
 * расходятся на пиксель-другой, это не перенос.
 */
export function markLineStarts(row) {
  let bottom = null;
  for (const item of row.children) {
    if (!item.classList.contains("fx-bar-item")) continue;
    const starts = bottom !== null && item.offsetTop >= bottom;
    const sep = item.previousElementSibling;
    if (sep?.classList.contains("fx-bar-sep")) sep.toggleAttribute("data-line-break", starts);
    bottom = item.offsetTop + item.offsetHeight;
  }
}

function useLineStarts(ref) {
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return undefined;
    markLineStarts(row);
    if (typeof ResizeObserver !== "function") return undefined;
    /* Ширина кадра, язык подписей и выбранный пункт меняют, где рвётся строка: следим за строкой и за каждым органом. */
    const watcher = new ResizeObserver(() => markLineStarts(row));
    watcher.observe(row);
    for (const item of row.children) watcher.observe(item);
    return () => watcher.disconnect();
  });
}

/**
 * Подпись кнопки, ширина которой не зависит от выделения: выбранная пишется жирнее, и без запаса ширины весь ряд сдвигался на пиксель при каждом выборе
 * (Винтовка 70 ↔ 69 px, 17.12.2026). Невидимая копия подписи жирным начертанием (`data-text`, `effects-studio.css`) держит ширину жирной; имя кнопки — в `title`.
 */
export function steadyLabels(options) {
  return options.map((option) =>
    typeof option.label === "string"
      ? { ...option, title: option.title || option.label, label: <span className="fx-bar-text" data-text={option.label}>{option.label}</span> }
      : option,
  );
}

/**
 * @param {object} props
 * @param {Array<{ id: string, label: string, options: Array<{ value: string, label: string }>, value: string, onChange: (value: string) => void }>} props.groups
 * @param {string} props.label — имя всей строки для читалки
 * @param {() => void} props.onAgain — «Повторить выстрел»
 * @param {*} [props.extra] — органы хозяина перед группами
 */
export default function FxLoopBar({ groups, label, onAgain, extra = null }) {
  const rowRef = useRef(null);
  useLineStarts(rowRef);
  const again = tr("Повторить выстрел");
  return (
    <div className="fx-bar-under" role="group" aria-label={label} ref={rowRef}>
      {extra ? <div className="fx-bar-item fx-bar-extra">{extra}</div> : null}
      {groups.map((group, index) => (
        <Fragment key={group.id}>
          {index || extra ? <span className="fx-bar-sep" aria-hidden="true" /> : null}
          <SegmentedControl size="sm" className="fx-bar-item fx-bar-group" label={group.label} options={steadyLabels(group.options)} value={group.value} onChange={group.onChange} />
        </Fragment>
      ))}
      {groups.length || extra ? <span className="fx-bar-sep" aria-hidden="true" /> : null}
      <Button variant="ghost" size="sm" className="fx-bar-item fx-bar-again" icon={<ArrowCounterClockwise />} aria-label={again} title={again} onClick={onAgain} />
    </div>
  );
}
