/*
 * «Животные» в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/animals/V1*.png`). Прежняя панель (`AnimalsInspector` с инструментами и списком в доке) не тронута:
 * этот вид включает `workshopV1Enabled()` у входа в `AnimalsStudio`.
 *
 * Слои: «Всё сразу» (это животное как в игре, все животные как в игре; только когда есть правки), «Животное: …» (прежний список с поиском — в теле
 * строки), «Шкура» (перекраска: «Как в игре» / свой цвет, сила, яркость), «Свечение» и «Метка над животным» — строки-слои:
 * «+ Добавить» ставит слой, «⋯ → Удалить» снимает (настройки остаются, как у прежнего выключателя). Шаблонов нет: значки
 * метки — галереей в её строке, первая плитка — «+ своя эмблема». Животное в кадре одно — выбор и так ясен
 * (`selection="none"` у каркаса). Состояние и правки — прежние (`onChange(section, values, label)`).
 */

import { useState } from "react";
import {
  ANIMAL_DEFAULTS,
  ANIMAL_LIMITS,
  ICON_IDS,
  ICON_NAMES,
  iconSvg,
} from "@modovik/climb-contract/animals";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import Switch from "../../../components/ui/Switch.jsx";
import { Plus } from "../../../components/ui/icons.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import { tr, useTr } from "../../../locales/ui.js";
import AnimalList from "./AnimalList.jsx";
import { EmblemPicker } from "./AnimalsInspector.jsx";

/* Образцы цвета — те же, что у прежней панели: природные оттенки для шкуры, яркие — для свечения и метки. */
const COLOUR_SWATCHES = Object.freeze([
  "#8a5a3b",
  "#3b2a20",
  "#d8c7a0",
  "#f2f2ee",
  "#c4562e",
  "#2f6f4e",
  "#2f5c8a",
  "#7a4fb5",
  "#d6336c",
]);
const SIGNAL_SWATCHES = Object.freeze([
  "#ffd23f",
  "#5fe0ff",
  "#ff5a5f",
  "#7dff6b",
  "#ff8a1f",
  "#c77dff",
  "#ffffff",
  "#ff3df2",
  "#2f7bff",
]);

const dataUri = (svg) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const percentRange = (range) => ({
  min: Math.round(range.min * 100),
  max: Math.round(range.max * 100),
});
const STRENGTH_PERCENT = percentRange(ANIMAL_LIMITS.strength);
const BRIGHTNESS_PERCENT = percentRange(ANIMAL_LIMITS.brightness);
const GLOW_ALPHA_PERCENT = percentRange(ANIMAL_LIMITS.glowAlpha);
const EMBLEM_OPACITY_PERCENT = percentRange(ANIMAL_LIMITS.markerOpacity);

/* Части облика «как в игре»: «⋯ → Вернуть как было» ставит стандартные числа и цвет, не трогая, включена ли часть. */
const COLOUR_STOCK = Object.freeze({
  hex: ANIMAL_DEFAULTS.colour,
  strength: ANIMAL_LIMITS.strength.standard,
  brightness: ANIMAL_LIMITS.brightness.standard,
});
const GLOW_STOCK = Object.freeze({
  hex: ANIMAL_DEFAULTS.glow,
  power: ANIMAL_LIMITS.glowPower.standard,
  reach: ANIMAL_LIMITS.glowReach.standard,
  alpha: ANIMAL_LIMITS.glowAlpha.standard,
});
const MARKER_STOCK = Object.freeze({
  hex: ANIMAL_DEFAULTS.marker,
  height: ANIMAL_LIMITS.markerHeight.standard,
  size: ANIMAL_LIMITS.markerSize.standard,
  modelSize: ANIMAL_LIMITS.markerModelSize.standard,
  opacity: ANIMAL_LIMITS.markerOpacity.standard,
  power: ANIMAL_LIMITS.markerPower.standard,
  pole: true,
});
/* Квадрат цвета в миниатюре строки. */
const CHIP = Object.freeze({ display: "block", width: "100%", height: "100%" });
const differs = (part, stock) =>
  Object.entries(stock).some(([key, value]) => part[key] !== value);

function Range({ range, label, value, unit, step, hint, disabled, onChange }) {
  return (
    <Slider
      editable
      label={label}
      hint={hint}
      value={value}
      min={range.min}
      max={range.max}
      step={step}
      unit={unit}
      disabled={disabled}
      onChange={onChange}
    />
  );
}

/* Животное из дополнения Rockstar — только просмотр: органы строки выключены, как у прежней панели. */
function Locked({ installable, children }) {
  return (
    <fieldset className="animals-fieldset" disabled={!installable}>
      {!installable && (
        <p className="fx-hint animals-preview-only" role="note">
          {tr(
            "Животное из дополнения Rockstar: слой Astral грузится раньше его файлов, поэтому облик на него пока не ставится — модель только для просмотра.",
          )}
        </p>
      )}
      {children}
    </fieldset>
  );
}

const markerKinds = () => [
  { value: "icon", label: tr("Значок"), title: tr("Готовый значок-силуэт") },
  {
    value: "emblem",
    label: tr("Своя эмблема"),
    title: tr("Своя картинка вместо значка"),
  },
  { value: "model", label: tr("Модель"), title: tr("Модель животного в небе") },
];

export default function AnimalsLayersV1({
  animal,
  look,
  installable,
  animals,
  currentId,
  query,
  onQuery,
  lookOf,
  onPickAnimal,
  onChange,
  edited,
  onResetAnimal,
  onResetAll,
  changedAnimals,
}) {
  useTr();
  const [openId, setOpenId] = useState("colour");
  const { colour, glow, marker } = look;
  const kind = marker.kind;
  const picture = dataUri(iconSvg(animal.icon, "#ffffff"));

  const add = (section, row) => {
    onChange(
      section,
      { on: true },
      section === "glow" ? tr("Животные: подсветка") : tr("Животные: метка"),
    );
    setOpenId(row);
  };

  return (
    <V1Layers
      title={tr("Слои")}
      open={openId}
      onOpenChange={setOpenId}
      footer={
        <V1ResetBar
          changed={changedAnimals}
          onResetAll={changedAnimals ? onResetAll : undefined}
        />
      }
    >
      {/* «Всё сразу» у животных — только сбросы: пока менять нечего, строки нет (п. 8, строка без функции). */}
      {edited || changedAnimals ? (
        <>
          <V1AllAtOnce
            summary={tr("Это животное как в игре · Все животные как в игре")}
          >
            <ActionRows
              label={tr("Всё сразу")}
              actions={[
                edited && {
                  id: "reset-animal",
                  label: tr("Это животное — как в игре"),
                  onClick: onResetAnimal,
                },
                changedAnimals && {
                  id: "reset-all",
                  label: tr("Все животные как в игре"),
                  onClick: onResetAll,
                },
              ]}
            />
          </V1AllAtOnce>
          <V1Divider />
        </>
      ) : null}
      <V1Group title={tr("Какое животное")}>
        <V1Row
          id="animal"
          title={tr("Животное: {0}").replace("{0}", tr(animal.name))}
          meta={tr("Найти животное · все животные игры")}
          thumb={picture}
        >
          <AnimalList
            animals={animals}
            currentId={currentId}
            query={query}
            onQuery={onQuery}
            lookOf={lookOf}
            onPick={onPickAnimal}
          />
        </V1Row>
      </V1Group>
      <V1Group title={tr("Животное")}>
        <V1Row
          id="colour"
          title={tr("Шкура")}
          meta={tr("Перекраска: цвет · сила · яркость")}
          thumb={picture}
          swatch={colour.on ? colour.hex : null}
          changed={colour.on}
          menu={
            installable
              ? {
                  onColor: () => setOpenId("colour"),
                  onReset:
                    colour.on || differs(colour, COLOUR_STOCK)
                      ? () =>
                          onChange(
                            "colour",
                            { ...COLOUR_STOCK, on: false },
                            tr("Животные: перекраска"),
                          )
                      : undefined,
                }
              : null
          }
        >
          <Locked installable={installable}>
            <V1Gallery
              label={tr("Шкура")}
              fit="cover"
              own={{
                label: tr("Свой цвет"),
                onClick: () =>
                  onChange("colour", { on: true }, tr("Животные: перекраска")),
                disabled: !installable,
              }}
              items={[
                {
                  id: "game",
                  label: tr("Как в игре"),
                  image: picture,
                  disabled: !installable,
                },
              ]}
              value={colour.on ? null : "game"}
              onChange={() =>
                onChange("colour", { on: false }, tr("Животные: перекраска"))
              }
            />
            <V1Field label={tr("Цвет")}>
              <ColorSwatches
                label={tr("Цвет животного")}
                colours={COLOUR_SWATCHES}
                auto="Как в игре"
                value={colour.on ? colour.hex : null}
                disabled={!installable}
                onChange={(hex) =>
                  hex
                    ? onChange(
                        "colour",
                        { hex, on: true },
                        tr("Животные: цвет"),
                      )
                    : onChange(
                        "colour",
                        { on: false },
                        tr("Животные: перекраска"),
                      )
                }
              />
            </V1Field>
            <V1Fine count={2} columns={2} defaultOpen>
              <Range
                range={STRENGTH_PERCENT}
                label={tr("Сила")}
                value={Math.round(colour.strength * 100)}
                unit="%"
                step={5}
                disabled={!colour.on}
                onChange={(value) =>
                  onChange(
                    "colour",
                    { strength: value / 100 },
                    tr("Животные: сила цвета"),
                  )
                }
              />
              <Range
                range={BRIGHTNESS_PERCENT}
                label={tr("Яркость")}
                value={Math.round(colour.brightness * 100)}
                unit="%"
                step={5}
                disabled={!colour.on}
                onChange={(value) =>
                  onChange(
                    "colour",
                    { brightness: value / 100 },
                    tr("Животные: яркость"),
                  )
                }
              />
            </V1Fine>
            <p className="fx-hint">
              {tr(
                "Цвет красит все расцветки шерсти или перьев животного. Светотень, пятна и глаза остаются: средний тон листа становится выбранным цветом.",
              )}
            </p>
            <p className="fx-hint">
              {animal?.layout === "streamed"
                ? tr(
                    "Листы цвета частей тела: голова, грудь, зад и ошейник. Игра сама выбирает расцветку животного — красятся все.",
                  )
                : tr(
                    "Листы цвета тела (все расцветки одного животного). Размер, формат и число уровней листа остаются как в игре.",
                  )}
            </p>
            <p className="fx-hint">
              {tr(
                "Меняются файлы животных в вашей GTA: цвет, подсветка и метка видны только вам, на любом сервере, где эти звери есть. Размер животного не меняется — модель без физики разошлась бы с хитбоксом.",
              )}
            </p>
          </Locked>
        </V1Row>
        {glow.on ? (
          <V1Row
            id="glow"
            title={tr("Свечение")}
            meta={tr("Подсветка: цвет · сила · толщина · прозрачность")}
            thumb={<span style={{ ...CHIP, background: glow.hex }} />}
            swatch={glow.hex}
            changed
            menu={
              installable
                ? {
                    onColor: () => setOpenId("glow"),
                    onReset: differs(glow, GLOW_STOCK)
                      ? () =>
                          onChange(
                            "glow",
                            { ...GLOW_STOCK },
                            tr("Животные: подсветка"),
                          )
                      : undefined,
                    onRemove: () =>
                      onChange(
                        "glow",
                        { on: false },
                        tr("Животные: подсветка"),
                      ),
                  }
                : null
            }
          >
            <Locked installable={installable}>
              <V1Field label={tr("Цвет")}>
                <ColorSwatches
                  label={tr("Цвет подсветки")}
                  colours={SIGNAL_SWATCHES}
                  value={glow.hex}
                  disabled={!installable}
                  onChange={(hex) =>
                    hex &&
                    onChange(
                      "glow",
                      { hex, on: true },
                      tr("Животные: цвет подсветки"),
                    )
                  }
                />
              </V1Field>
              <V1Fine count={3} columns={2} defaultOpen>
                <Range
                  range={ANIMAL_LIMITS.glowPower}
                  label={tr("Сила свечения")}
                  value={glow.power}
                  step={0.1}
                  hint={tr("Ночью оболочка светится сильнее, чем днём")}
                  onChange={(power) =>
                    onChange("glow", { power }, tr("Животные: сила свечения"))
                  }
                />
                <Range
                  range={ANIMAL_LIMITS.glowReach}
                  label={tr("Толщина")}
                  value={glow.reach}
                  unit={tr("см")}
                  step={0.5}
                  onChange={(reach) =>
                    onChange(
                      "glow",
                      { reach },
                      tr("Животные: толщина оболочки"),
                    )
                  }
                />
                <Range
                  range={GLOW_ALPHA_PERCENT}
                  label={tr("Прозрачность")}
                  value={Math.round(glow.alpha * 100)}
                  unit="%"
                  step={5}
                  onChange={(value) =>
                    onChange(
                      "glow",
                      { alpha: value / 100 },
                      tr("Животные: прозрачность оболочки"),
                    )
                  }
                />
              </V1Fine>
              <p className="fx-hint">
                {tr(
                  "Тонкая светящаяся оболочка по форме тела — на сантиметры больше самого животного. Тело, кости и хитбокс те же, оболочка в них не попадает.",
                )}
              </p>
            </Locked>
          </V1Row>
        ) : null}
        {marker.on ? (
          <V1Row
            id="marker"
            title={tr("Метка над животным")}
            meta={tr("Значок · своя эмблема · модель · цвет · высота")}
            thumb={dataUri(iconSvg(marker.icon, marker.hex))}
            swatch={marker.hex}
            changed
            menu={
              installable
                ? {
                    onColor: () => setOpenId("marker"),
                    onReset: differs(marker, MARKER_STOCK)
                      ? () =>
                          onChange(
                            "marker",
                            { ...MARKER_STOCK },
                            tr("Животные: метка"),
                          )
                      : undefined,
                    onRemove: () =>
                      onChange("marker", { on: false }, tr("Животные: метка")),
                  }
                : null
            }
          >
            <Locked installable={installable}>
              <V1Gallery
                label={tr("Значок")}
                own={{
                  label: tr("своя эмблема"),
                  title: tr("Своя картинка вместо значка"),
                  disabled: !installable,
                  onClick: () =>
                    onChange(
                      "marker",
                      { kind: "emblem", on: true },
                      tr("Животные: вид метки"),
                    ),
                }}
                items={ICON_IDS.map((id) => ({
                  id,
                  label: tr(ICON_NAMES[id]),
                  image: dataUri(
                    iconSvg(
                      id,
                      kind === "icon" && marker.icon === id
                        ? marker.hex
                        : "#c9cdd6",
                    ),
                  ),
                  disabled: !installable,
                }))}
                value={kind === "icon" ? marker.icon : null}
                onChange={(icon) =>
                  onChange(
                    "marker",
                    { kind: "icon", icon, on: true },
                    tr("Животные: значок"),
                  )
                }
              />
              <SegmentedControl
                label={tr("Вид метки")}
                size="sm"
                options={markerKinds()}
                value={kind}
                onChange={(next) =>
                  onChange(
                    "marker",
                    { kind: next, on: true },
                    tr("Животные: вид метки"),
                  )
                }
              />
              {kind === "emblem" && (
                <EmblemPicker
                  marker={marker}
                  disabled={!installable}
                  onChange={onChange}
                />
              )}
              {kind === "model" && (
                <p className="fx-hint">
                  {tr(
                    "Копия самого животного: его же сетка тела, залитая одним цветом, парит над ним. Пропорции те же, размер — длинная сторона копии ниже; цвет общий для копии и «палочки».",
                  )}
                </p>
              )}
              <V1Field
                label={
                  kind === "emblem"
                    ? tr("Цвет палочки")
                    : kind === "model"
                      ? tr("Цвет копии")
                      : tr("Цвет")
                }
              >
                <ColorSwatches
                  label={
                    kind === "emblem"
                      ? tr("Цвет палочки метки")
                      : kind === "model"
                        ? tr("Цвет копии животного")
                        : tr("Цвет метки")
                  }
                  colours={SIGNAL_SWATCHES}
                  value={marker.hex}
                  disabled={!installable}
                  onChange={(hex) =>
                    hex &&
                    onChange(
                      "marker",
                      { hex, on: true },
                      tr("Животные: цвет метки"),
                    )
                  }
                />
              </V1Field>
              <V1Fine count={kind === "emblem" ? 4 : 3} columns={2} defaultOpen>
                <Range
                  range={ANIMAL_LIMITS.markerHeight}
                  label={tr("Высота над спиной")}
                  value={marker.height}
                  unit={tr("м")}
                  step={0.5}
                  hint={tr(
                    "До 12 м: выше метка вышла бы за предел видимости модели и пропала вместе с животным",
                  )}
                  onChange={(height) =>
                    onChange("marker", { height }, tr("Животные: высота метки"))
                  }
                />
                {kind === "emblem" && (
                  <Range
                    range={EMBLEM_OPACITY_PERCENT}
                    label={tr("Непрозрачность")}
                    value={Math.round(marker.opacity * 100)}
                    unit="%"
                    step={5}
                    onChange={(value) =>
                      onChange(
                        "marker",
                        { opacity: value / 100 },
                        tr("Животные: непрозрачность эмблемы"),
                      )
                    }
                  />
                )}
                {kind === "model" ? (
                  <Range
                    range={ANIMAL_LIMITS.markerModelSize}
                    label={tr("Размер копии")}
                    value={marker.modelSize}
                    unit={tr("м")}
                    step={0.5}
                    hint={tr(
                      "Длинная сторона копии. Один в один не годится: кит длиннее 15 м, а курицу с земли не разглядеть",
                    )}
                    onChange={(modelSize) =>
                      onChange(
                        "marker",
                        { modelSize },
                        tr("Животные: размер копии"),
                      )
                    }
                  />
                ) : (
                  <Range
                    range={ANIMAL_LIMITS.markerSize}
                    label={
                      kind === "emblem"
                        ? tr("Размер эмблемы")
                        : tr("Размер значка")
                    }
                    value={marker.size}
                    unit={tr("м")}
                    step={0.1}
                    onChange={(size) =>
                      onChange(
                        "marker",
                        { size },
                        tr("Животные: размер значка"),
                      )
                    }
                  />
                )}
                <Range
                  range={ANIMAL_LIMITS.markerPower}
                  label={tr("Яркость свечения")}
                  value={marker.power}
                  step={0.1}
                  onChange={(power) =>
                    onChange("marker", { power }, tr("Животные: яркость метки"))
                  }
                />
              </V1Fine>
              <label className="ui-field animals-pole">
                <span>{tr("«Палочка» от животного до значка")}</span>
                <Switch
                  checked={marker.pole}
                  label={tr("Палочка")}
                  onChange={(pole) =>
                    onChange("marker", { pole }, tr("Животные: палочка"))
                  }
                />
              </label>
              <p className="fx-hint">
                {tr(
                  "Значок горит над животным и виден издалека: посмотрел в небо — видишь, где оно. Видна, пока животное прогружено игрой, и только у вас на экране.",
                )}
              </p>
            </Locked>
          </V1Row>
        ) : null}
        {installable && !glow.on ? (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Добавить свечение")}
            onClick={() => add("glow", "glow")}
          />
        ) : null}
        {installable && !marker.on ? (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Добавить метку над животным")}
            onClick={() => add("marker", "marker")}
          />
        ) : null}
      </V1Group>
    </V1Layers>
  );
}
