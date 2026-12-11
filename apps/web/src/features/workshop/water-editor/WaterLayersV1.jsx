/*
 * Вода в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/water/V1*.png`). Прежняя панель (`WaterInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `WaterStudio`.
 *
 * Слои: «Всё сразу» (сверху и под водой одним цветом), «Вода» (готовая вода картинками, цвет, тонкая настройка —
 * прозрачность и облик цвета), «Второй цвет» (у градиента — у берега / на глубине), «Под водой». Строка раскрывается вниз,
 * настройки — под ней. Шаблонов нет: готовая вода — галерея в строке «Вода». Выделения в кадре нет: вода одна, ясно,
 * что правишь (`selection="none"` у каркаса).
 */

import { useState } from "react";
import {
  waterProjectIsVanilla,
  WATER_PRESETS,
  WATER_VANILLA_TRANSPARENCY,
  matchingWaterPreset,
} from "@modovik/climb-contract/recolor/water";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import { Drop, Plus, Waves } from "../../../components/ui/icons.jsx";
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
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import { waterPresetPicture } from "./water-preset-pictures.js";
import {
  WATER_DIRECTION_LABELS,
  WATER_SWATCHES,
  percentText,
  waterColourLabels,
} from "./water-text.js";
import { tr, useTr } from "../../../locales/ui.js";

const DEEP_DEFAULT = "#002d63";

/* Квадрат цвета для миниатюры строки. */
const Chip = ({ colour }) => (
  <span className="v1-water-chip" style={{ background: colour }} />
);

const seaChanged = (sea) =>
  sea.tint || Math.abs(sea.transparency - WATER_VANILLA_TRANSPARENCY) >= 0.05;

export default function WaterLayersV1({
  project,
  presetProject = project,
  onGroup,
  onUnder,
  onPreset,
  onStock,
}) {
  useTr();
  /* Открытая строка: одна за раз; «Цвет» в «⋯» раскрывает свою строку. */
  const [openId, setOpenId] = useState("water");
  const sea = project.sea;
  const under = project.under;
  const look = normalizeColourEffect(sea.look);
  const preset = matchingWaterPreset(presetProject);
  const gradient = sea.tint && look.mode === "gradient";
  const names = waterColourLabels(look);
  const changedSea = seaChanged(sea);
  const changedUnder = under.mode !== "same";
  const changed = [changedSea, changedUnder].filter(Boolean).length;

  const setLook = (next, step) =>
    onGroup(
      "sea",
      { tint: true, look: normalizeColourEffect({ ...look, ...next }) },
      step,
    );
  const paint = (colour, step = tr("Свой цвет воды")) =>
    colour
      ? setLook({ mode: gradient ? look.mode : "solid", colour }, step)
      : onGroup("sea", { tint: false }, tr("Цвет воды как в игре"));
  const resetSea = () =>
    onGroup(
      "sea",
      { tint: false, transparency: WATER_VANILLA_TRANSPARENCY },
      tr("Вода как в игре"),
    );
  const allOneColour = (colour) => {
    onGroup(
      "sea",
      {
        tint: true,
        look: normalizeColourEffect({ ...look, mode: "solid", colour }),
      },
      tr("Сверху и под водой одним цветом"),
    );
    onUnder({ mode: "same" }, tr("Сверху и под водой одним цветом"));
  };
  const presetItems = WATER_PRESETS.map((item) => ({
    id: item.id,
    label: tr(item.label),
    title: tr(item.description),
    image: waterPresetPicture(item.id),
  }));

  return (
    <V1Layers
      title={tr("Слои")}
      open={openId}
      onOpenChange={setOpenId}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={
            onStock && !waterProjectIsVanilla(project) ? onStock : undefined
          }
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Сверху и под водой одним цветом")}
        applied={sea.tint && look.mode === "solid" && under.mode === "same"}
      >
        <V1Field label={tr("Сверху и под водой одним цветом")}>
          <ColorSwatches
            label={tr("Цвет всей воды")}
            colours={WATER_SWATCHES}
            value={
              sea.tint && look.mode === "solid" && under.mode === "same"
                ? look.colour
                : null
            }
            onChange={(colour) => (colour ? allOneColour(colour) : resetSea())}
          />
        </V1Field>
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Цвет воды")}>
        <V1Row
          id="water"
          title={tr("Вода")}
          meta={tr("Море, озёра и реки")}
          thumb={
            waterPresetPicture(preset || "game") || <Waves aria-hidden="true" />
          }
          swatch={sea.tint ? look.colour : null}
          changed={changedSea}
          menu={{
            onColor: () => setOpenId("water"),
            onReset: changedSea ? resetSea : undefined,
          }}
        >
          <V1Gallery
            label={tr("Готовая вода")}
            own={{
              label: tr("Свой цвет"),
              onClick: () => paint(sea.tint ? look.colour : WATER_SWATCHES[1]),
            }}
            items={presetItems}
            value={preset || null}
            onChange={(id) => {
              const item = WATER_PRESETS.find((entry) => entry.id === id);
              if (item) onPreset(item);
            }}
          />
          <V1Field label={gradient ? tr(names.first) : tr("Цвет")}>
            <ColorSwatches
              label={tr("Цвет воды")}
              colours={WATER_SWATCHES}
              auto="Как в игре"
              value={sea.tint ? look.colour : null}
              onChange={(colour) => paint(colour)}
            />
          </V1Field>
          <V1Fine count={sea.tint ? 2 : 1} columns={1} defaultOpen>
            <Slider
              label={tr("Прозрачность")}
              value={sea.transparency}
              min={0}
              max={100}
              step={1}
              format={percentText}
              editable
              onChange={(transparency) =>
                onGroup("sea", { transparency }, "Прозрачность")
              }
            />
            {sea.tint ? (
              <V1Field wide>
                <ColourEffectField
                  label={tr("Цвет воды")}
                  value={sea.look}
                  swatches={WATER_SWATCHES}
                  directionLabels={WATER_DIRECTION_LABELS}
                  colourLabels={waterColourLabels}
                  onChange={(next, step) =>
                    onGroup("sea", { look: next }, step)
                  }
                />
              </V1Field>
            ) : null}
          </V1Fine>
        </V1Row>
        {gradient ? (
          <V1Row
            id="second"
            title={tr(names.second)}
            meta={tr(WATER_DIRECTION_LABELS[look.direction] || "")}
            thumb={<Chip colour={look.colour2} />}
            swatch={look.colour2}
            changed
            menu={{
              onColor: () => setOpenId("second"),
              onRemove: () =>
                setLook({ mode: "solid" }, tr("Без второго цвета")),
            }}
          >
            <V1Field label={tr("Цвет")}>
              <ColorSwatches
                label={tr(names.second)}
                colours={WATER_SWATCHES}
                value={look.colour2}
                onChange={(colour2) =>
                  colour2 && setLook({ colour2 }, tr(names.second))
                }
              />
            </V1Field>
          </V1Row>
        ) : sea.tint ? (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Второй цвет: у берега и на глубине")}
            onClick={() =>
              setLook(
                {
                  mode: "gradient",
                  direction: "height",
                  colour2: DEEP_DEFAULT,
                },
                tr("Второй цвет воды"),
              )
            }
          />
        ) : null}
      </V1Group>
      <V1Group title={tr("Под водой")}>
        <V1Row
          id="under"
          title={tr("Под водой")}
          meta={
            under.mode === "own"
              ? tr("Свой цвет · видимость · чистота")
              : under.mode === "game"
                ? tr("Как в игре")
                : tr("Как у воды сверху")
          }
          thumb={
            under.mode === "own" ? (
              <Chip colour={under.colour} />
            ) : (
              <Drop aria-hidden="true" />
            )
          }
          swatch={under.mode === "own" ? under.colour : null}
          changed={changedUnder}
          menu={{
            onColor: () => setOpenId("under"),
            onReset: changedUnder
              ? () =>
                  onUnder({ mode: "same" }, tr("Под водой как у воды сверху"))
              : undefined,
          }}
        >
          <V1Gallery
            label={tr("Цвет под водой")}
            own={{
              label: tr("Свой цвет"),
              onClick: () =>
                onUnder({ mode: "own" }, tr("Свой цвет под водой")),
            }}
            items={[
              {
                id: "same",
                label: tr("Как у воды сверху"),
                icon: <Waves aria-hidden="true" />,
              },
              {
                id: "game",
                label: tr("Под водой как в игре"),
                icon: <Drop aria-hidden="true" />,
              },
            ]}
            value={under.mode === "own" ? null : under.mode}
            onChange={(mode) =>
              onUnder(
                { mode },
                tr(
                  mode === "game"
                    ? "Под водой как в игре"
                    : "Под водой как у воды сверху",
                ),
              )
            }
          />
          <V1Field label={tr("Цвет")}>
            <ColorSwatches
              label={tr("Свой цвет под водой")}
              colours={WATER_SWATCHES}
              value={under.mode === "own" ? under.colour : null}
              onChange={(colour) =>
                colour &&
                onUnder(
                  under.mode === "own" ? { colour } : { mode: "own", colour },
                  tr("Цвет под водой"),
                )
              }
            />
          </V1Field>
          {under.mode === "own" ? (
            <V1Fine count={2} columns={2} defaultOpen>
              <Slider
                label={tr("Видимость под водой")}
                value={under.transparency}
                min={0}
                max={100}
                step={1}
                format={percentText}
                editable
                onChange={(transparency) =>
                  onUnder({ transparency }, "Видимость под водой")
                }
              />
              <Slider
                label={tr("Чистота")}
                value={under.clarity}
                min={0}
                max={100}
                step={1}
                format={percentText}
                editable
                onChange={(clarity) =>
                  onUnder({ clarity }, "Чистота под водой")
                }
              />
            </V1Fine>
          ) : null}
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}
