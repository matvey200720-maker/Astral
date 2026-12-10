/*
 * Режим настройки плитки «Деревья» (слово владельца 27.11.2026: «лёгкая
 * настройка и большая»): «Простая» — один набор на все деревья, два-три
 * действия до «Применить»; «Подробная» — по группам и по каждому виду дерева.
 * Режим — только вид окна: проект один, настройки по группам и деревьям при
 * переключении не теряются и не применяются молча.
 */

import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import { useTr } from "../../../locales/ui.js";
import SectionHeading from "../section-help.jsx";

export const TREES_MODES = Object.freeze([
  Object.freeze({ value: "simple", label: "Простая" }),
  Object.freeze({
    value: "detailed",
    label: "Подробная",
    title: "Настройки по группам деревьев и по каждому виду отдельно",
  }),
]);

/* Что задаёт «Простая», зависит от инструмента: у листопада и у гирлянд разные ручки. */
const SIMPLE_TEXT = Object.freeze({
  leaves: Object.freeze({
    title:
      "Один набор настроек на все деревья сразу: форма, цвет, скорость, густота",
    help: "«Простая»: один набор на все деревья сразу — форма, цвет, скорость и густота. «Подробная»: свой набор у группы деревьев или у одного вида; у кого свои настройки, видно в списке, а «Как у всех» возвращает вид к общим.",
    hint: "Один набор на все деревья: форма, цвет, скорость и густота листопада.",
  }),
  garlands: Object.freeze({
    title:
      "Один набор настроек на все деревья сразу: вид, цвета, расположение, размер",
    help: "«Простая»: один набор на все деревья сразу — вид, цвета, расположение и размер гирлянды. «Подробная»: свой набор у группы деревьев или у одного вида; у кого свои настройки, видно в списке, а «Как у всех» возвращает вид к общим.",
    hint: "Один набор на все деревья: вид, цвета, расположение и размер гирлянды.",
  }),
});

/**
 * @param {object} props
 * @param {"leaves"|"garlands"} [props.tool] — открытый инструмент
 * @param {"simple"|"detailed"} props.mode
 * @param {(mode: string) => void} props.onMode
 * @param {number} props.customCount — у скольких групп и деревьев свои настройки
 * @param {boolean} [props.vegetationRebuild] — после «Применить» растительность соберётся заново («В разнобой» на деревьях)
 */
export default function TreesMode({
  tool = "leaves",
  mode,
  onMode,
  customCount = 0,
  vegetationRebuild = false,
}) {
  const tr = useTr();
  const simple = SIMPLE_TEXT[tool] || SIMPLE_TEXT.leaves;
  return (
    <section
      className="ui-panel fx-section trees-mode"
      aria-label={tr("Режим настройки")}
    >
      <SectionHeading title={tr("Режим настройки")} help={[simple.help]} />
      <SegmentedControl
        label={tr("Режим настройки")}
        className="trees-mode-switch"
        size="sm"
        options={TREES_MODES.map((item) => ({
          value: item.value,
          label: tr(item.label),
          title: tr(item.title || simple.title),
        }))}
        value={mode}
        onChange={onMode}
      />
      {mode === "simple" ? (
        <p className="fx-hint trees-mode-note" data-testid="trees-mode-note">
          {customCount > 0
            ? tr(
                "У части групп и деревьев настройки свои — они остаются как есть. Чтобы их увидеть или изменить, откройте «Подробная».",
              )
            : tr(simple.hint)}
        </p>
      ) : null}
      {vegetationRebuild ? (
        <p className="fx-hint trees-mode-note" data-testid="trees-rebuild-note">
          {tr(
            "Растительность соберётся заново: в ней включено «В разнобой» для деревьев. Это может занять несколько минут.",
          )}
        </p>
      ) : null}
    </section>
  );
}
