import MenuButton from "../../../components/ui/MenuButton.jsx";
import { ArrowsLeftRight, Warning } from "../../../components/ui/icons.jsx";

/*
 * Плашка экрана игры над превью (владелец 14.12.2026: «колхозную толстую карточку сделать маленькой: просто полоска с
 * разрешением и стрелочка, чтобы было понятно, что можно раскрыть… не надо "Экран игры", много текста»).
 *
 *   [ ⚠ 2560×1440 · 5:4 ⇄ → 4:3 ⌄ ]
 *
 * Одна группа высотой с соседние (`ui-segmented is-sm`), одна кнопка внутри. Всё, что было строкой и абзацами, — в
 * подсказке плашки и в выпадающем списке: сводка экрана, откуда он известен, «показано для…», от чего считано «в размер
 * игры». Тревога (экран не читается, Enhanced) — значком ⚠ на самой плашке. Без выбора (`options` пуст) плашка просто
 * показывает экран, без стрелки.
 *
 * Плашка одна на все редакторы: `GameScreenLine` (форма экрана для предпросмотра) и меню разрешения в строке мини-карты
 * (`RealResolutionMenu`) — это она; стили — `hud-preview.css` (`.gs-pill*`). В строке над кадром (`StageBar line`) она
 * сворачивается сама: на тесной ступени уходит форма (`fit-drop-2`).
 *
 * @param {object} props
 * @param {string|null} [props.resolution] «2560×1440»; `null` — разрешение неизвестно.
 * @param {string|null} [props.form] «5:4» — форма экрана.
 * @param {string|null} [props.shown] Форма, под которую показан предпросмотр, если она не форма игры: «→ 4:3».
 * @param {boolean} [props.stretched] Экран растянут (значок ⇄).
 * @param {boolean} [props.warning] Тревога: экран игры не прочитан.
 * @param {string} props.summary Одна фраза об экране — имя кнопки для читалки.
 * @param {string} [props.title] Подсказка: сводка и откуда это известно.
 * @param {Array} [props.options] Пункты выпадающего списка (`MenuButton`): сводка — первым пунктом-заголовком.
 * @param {string} [props.value] Отмеченный пункт списка.
 * @param {Function} [props.onSelect] `(значение) => void`.
 * @param {string} [props.className]
 * @param {object} [props.data] Атрибуты `data-*` группы.
 */
export default function ScreenPill({
  resolution = null,
  form = null,
  shown = null,
  stretched = false,
  warning = false,
  summary,
  title = "",
  options = [],
  value,
  onSelect,
  className = "",
  data = {},
}) {
  const face = (
    <span className="gs-pill-face">
      {warning ? <Warning className="gs-pill-warn" aria-hidden="true" /> : null}
      {resolution ? <span className="gs-pill-res">{resolution}</span> : null}
      {form ? (
        <span className={`gs-pill-form${resolution ? " fit-drop-2" : ""}`}>
          {form}
        </span>
      ) : null}
      {stretched ? (
        <ArrowsLeftRight
          className="gs-pill-stretch fit-drop-2"
          aria-hidden="true"
        />
      ) : null}
      {shown ? <span className="gs-pill-shown">{shown}</span> : null}
    </span>
  );
  const group = `ui-segmented is-sm gs-pill-group${className ? ` ${className}` : ""}`;
  if (!options.length)
    return (
      <div className={group} {...data}>
        <span
          className="gs-pill is-static"
          role="group"
          aria-label={summary}
          title={title || summary}
        >
          {face}
        </span>
      </div>
    );
  return (
    <div className={group} {...data}>
      <MenuButton
        variant="ghost"
        size="sm"
        buttonClassName="gs-pill"
        className="gs-pill-menu"
        label={face}
        ariaLabel={summary}
        title={title || summary}
        options={options}
        value={value}
        onSelect={onSelect}
      />
    </div>
  );
}
