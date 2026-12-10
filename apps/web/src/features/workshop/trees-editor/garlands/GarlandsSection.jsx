/*
 * Раздел «Гирлянды» редактора деревьев. Правит `work.garlands` (договор
 * `@modovik/tree-fx/garland-section.js`): каждая ручка — поле вида гирлянды
 * (`garlands.js`), которое уедет в модель дерева. Другого смысла у ручек нет.
 *
 * Лесенка «все деревья → группа → это дерево»: `level` говорит, на каком
 * уровне окно сейчас правит, `tree` — дерево, с которого уровень берётся
 * (запись описи `tree-set.js`). Поля показывают то, что действует на уровне,
 * правка пишется в этот уровень, а когда на уровне есть свои настройки,
 * появляется «Сбросить к общим».
 *
 * `value` — `work.garlands` (можно пустой), `onChange(next)` получает раздел
 * целиком. Деревья из паков игры (`patchday*`, `mp*`…) гирлянду получают, как
 * и остальные: все модели несёт контейнер (`tree-package.js`), окну это знать
 * не нужно.
 * `vegetation` — `{ realistic, variety }`: стоят ли «Реалистичные деревья» и
 * «В разнобой» из «Растительности» — их деревья гирлянд не получают.
 */

import {
  DECOR_RAINBOW_KINDS,
  decorKind,
} from "@modovik/street-light-contract/lamps";
import {
  TREE_AUTO,
  TREE_AUTO_FIELDS,
  TREE_GARLAND_KIND_IDS,
  TREE_LIMITS,
} from "@modovik/tree-fx/garlands.js";
import {
  garlandLevelValues,
  resetGarlandLevel,
  setGarlandLevel,
} from "@modovik/tree-fx/garland-section.js";
import ActionRows from "../../../../components/ui/ActionRows.jsx";
import ChoiceRadioGroup from "../../../../components/ui/ChoiceRadioGroup.jsx";
import ColorSwatches from "../../../../components/ui/ColorSwatches.jsx";
import Slider from "../../../../components/ui/Slider.jsx";
import SwitchLine from "../../../../components/ui/SwitchLine.jsx";
import { useTr } from "../../../../locales/ui.js";
import SectionHeading from "../../section-help.jsx";

const NBSP = "\u00a0";
const percent = (value) => `${Math.round(value)}${NBSP}%`;

/* Цвета огоньков: тёплые, как у гирлянд, и яркие праздничные. */
export const GARLAND_COLOURS = Object.freeze([
  "#FFC46E",
  "#FFE9B0",
  "#FFFFFF",
  "#FF3B3B",
  "#FF9A1F",
  "#3BFF6B",
  "#2EE6FF",
  "#4C7DFF",
  "#C25CFF",
  "#FF1FB4",
]);

/* Виды: названия — те же, что у украшений столбов фонарей, пояснения — про дерево. */
const KIND_HINT = Object.freeze({
  garland: "Лампочки на проводе вокруг ствола и по кроне",
  spiral: "Витая трубка вокруг ствола",
  ribbon: "Две полосы, как у леденца",
  stars: "Звёздочки по стволу и кроне",
  rings: "Неоновые обручи на стволе",
});

/* Где висит: подписи — строки словаря. */
export const GARLAND_PLACES = Object.freeze([
  { id: "auto", label: "По виду дерева" },
  { id: "trunk", label: "По стволу" },
  { id: "crown", label: "По кроне" },
  { id: "both", label: "Ствол и крона" },
]);

/* Шаг витка, шаг огоньков и число, когда «по размеру дерева» выключают: значения, с которых гирлянда начинала. */
const CLASSIC = Object.freeze({ pitch: 45, spacing: 18, lights: 700 });

const LEVEL_SWITCH = Object.freeze({
  all: "Гирлянда на всех деревьях",
  group: "Гирлянда на деревьях этой группы",
  model: "Гирлянда на этом дереве",
});

const LEVEL_HINT = Object.freeze({
  all: "Деревья без своих настроек берут вид отсюда.",
  group:
    "Правка действует на всю группу, кроме деревьев со своими настройками.",
  model: "Правка действует только на это дерево.",
});

/* Поля-ползунки: подпись, единица и шаг. Шаг витка, шаг огоньков и их число умеют «по размеру дерева». */
const SLIDERS = Object.freeze([
  { field: "pitch", label: "Шаг витка", unit: "см", step: 5 },
  { field: "spacing", label: "Шаг огоньков", unit: "см", step: 1 },
  { field: "lights", label: "Число огоньков", unit: "", step: 50 },
  { field: "glow", label: "Свечение", unit: "%", step: 10 },
  { field: "size", label: "Размер", unit: "%", step: 10 },
  { field: "from", label: "Участок: от", unit: "%", step: 5 },
  { field: "to", label: "Участок: до", unit: "%", step: 5 },
]);

/** Что раздел говорит о «Растительности» — строки словаря, которые окно показывает под настройками. */
export function garlandSectionNotes({
  vegetation = null,
  placeLost = null,
} = {}) {
  const notes = [];
  /* Приёмка деревьев 27.11.2026: «По стволу» молча уходила в крону, а причины в окне не было. `placeLost` — чего не нашлось (`tree-fx/garlands.js: placeLost`). */
  if (placeLost === "trunk")
    notes.push({
      text: "У этого дерева ствол не нашёлся, поэтому гирлянда повешена по кроне.",
    });
  if (placeLost === "crown")
    notes.push({
      text: "У этого дерева не нашлась крона, поэтому гирлянда повешена по стволу.",
    });
  /* «Растительность» ставит свои деревья: что именно она заменила, знает её установка, окно говорит только «стоит». */
  if (vegetation?.realistic)
    notes.push({
      text: "Стоит «Реалистичные деревья»: на деревьях, которые они заменили, гирлянды не будет.",
    });
  if (vegetation?.variety)
    notes.push({
      text: "Стоит «В разнобой»: на его копиях деревьев гирлянды не будет.",
    });
  return notes;
}

export default function GarlandsSection({
  value,
  onChange,
  tree = null,
  level = "all",
  vegetation = null,
  /* Чего не нашлось на дереве кадра: `"trunk"` | `"crown"` | `null` (статус превью, `garland-preview.js`: `lost`). */
  placeLost = null,
}) {
  const tr = useTr();
  const here = tree ? level : "all";
  const place = { level: here, tree };
  const { on, look, own } = garlandLevelValues(value, place);
  const set = (patch) => onChange?.(setGarlandLevel(value, place, patch));
  const auto = TREE_AUTO_FIELDS.every((field) => look[field] === TREE_AUTO);
  const rainbow = DECOR_RAINBOW_KINDS.includes(look.kind);

  const swatches = (label, field) => (
    <ColorSwatches
      label={tr(label)}
      colours={GARLAND_COLOURS}
      names={(code) => code}
      value={look[field]}
      onChange={(colour) => colour && set({ [field]: colour })}
    />
  );

  return (
    <div className="tree-garlands">
      <section
        className="ui-panel fx-section"
        aria-label={tr("Гирлянды на деревьях")}
      >
        <SectionHeading
          title={tr("Гирлянды на деревьях")}
          help={[
            "Гирлянда — часть модели дерева: огоньки сидят на коре и листве, а в игре она неподвижна и не мигает.",
            "Пальмы она обвивает по стволу, хвойные и кусты — по кроне, лиственные — по стволу и кроне.",
          ]}
        />
        <SwitchLine
          label={tr(LEVEL_SWITCH[here])}
          hint={tr(LEVEL_HINT[here])}
          checked={on}
          onChange={(next) => set({ on: next })}
        />
        {own.length > 0 && (
          <ActionRows
            label={tr("Свои настройки")}
            actions={[
              {
                id: "reset",
                label: tr("Сбросить к общим"),
                title: tr(
                  "Убрать свои настройки этого уровня: вид вернётся к общему",
                ),
                onClick: () => onChange?.(resetGarlandLevel(value, place)),
              },
            ]}
          />
        )}
      </section>

      {on && (
        <>
          <section
            className="ui-panel fx-section"
            aria-label={tr("Вид гирлянды")}
          >
            <SectionHeading title={tr("Вид гирлянды")} />
            <ChoiceRadioGroup
              label={tr("Вид гирлянды")}
              className="tree-garlands-kinds"
              value={look.kind}
              onChange={(kind) => set({ kind })}
              options={TREE_GARLAND_KIND_IDS.map((id) => ({
                value: id,
                title: tr(decorKind(id).label),
                description: tr(KIND_HINT[id]),
              }))}
            />
            <ChoiceRadioGroup
              label={tr("Где висит")}
              className="tree-garlands-places"
              value={look.place}
              onChange={(next) => set({ place: next })}
              options={GARLAND_PLACES.map((item) => ({
                value: item.id,
                title: tr(item.label),
              }))}
            />
          </section>

          <section
            className="ui-panel fx-section"
            aria-label={tr("Цвет гирлянды")}
          >
            <SectionHeading title={tr("Цвет гирлянды")} />
            {swatches("Цвет украшения", "colour")}
            {swatches("Второй цвет", "accent")}
            {rainbow && (
              <SwitchLine
                label={tr("Радуга огоньков")}
                checked={look.rainbow}
                onChange={(next) => set({ rainbow: next })}
              />
            )}
          </section>

          <section
            className="ui-panel fx-section"
            aria-label={tr("Размер и густота")}
          >
            <SectionHeading title={tr("Размер и густота")} />
            <SwitchLine
              label={tr("Подбирать по размеру дерева")}
              hint={tr(
                "Шаг витка — от обхвата ствола, шаг огоньков — от высоты, число огоньков — по виду дерева.",
              )}
              checked={auto}
              onChange={(next) =>
                set(
                  Object.fromEntries(
                    TREE_AUTO_FIELDS.map((field) => [
                      field,
                      next ? TREE_AUTO : CLASSIC[field],
                    ]),
                  ),
                )
              }
            />
            {SLIDERS.filter(
              ({ field }) => !(auto && TREE_AUTO_FIELDS.includes(field)),
            ).map(({ field, label, unit, step }) => {
              const [min, max] = TREE_LIMITS[field];
              const format = (shown) =>
                unit === "%"
                  ? percent(shown)
                  : `${Math.round(shown)}${unit ? NBSP + tr(unit) : ""}`;
              return (
                <Slider
                  key={field}
                  label={tr(label)}
                  ariaLabel={tr(label)}
                  value={Math.max(min, look[field])}
                  min={min}
                  max={max}
                  step={step}
                  format={format}
                  onChange={(next) => set({ [field]: next })}
                />
              );
            })}
          </section>
        </>
      )}

      {garlandSectionNotes({ vegetation, placeLost }).map((note) => (
        <p className="fx-hint tree-garlands-note" role="note" key={note.text}>
          {tr(note.text)}
        </p>
      ))}
    </div>
  );
}
