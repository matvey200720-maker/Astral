/*
 * Отделка здания и его частей в виде V1 (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/megamall/V1.png`, строка «Навесы»). Прежнее поле (`FinishField`) не тронуто.
 *
 * В раскрытой строке: галерея «Отделка» (первой — «+ Своя картинка», дальше «Как у всего здания», «Как в игре», «Градиент»,
 * «Радуга», «Перелив» и все узоры каталога), цвет кружками и «Тонкая настройка» — органы выбранной отделки, светотень листа и студия.
 * Картинок-образцов нет: плитки без настоящей картинки — значком. Все правки — прежним `onChange(patch, шаг)` части или здания.
 */

import { useMemo } from "react";
import {
  BUILDING_PART_IDS,
  buildingInventory,
} from "@modovik/climb-contract/recolor/buildings";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import {
  FINISH_FITS,
  FINISH_FIT_LABELS,
  FINISH_GRADIENTS,
  FINISH_LIMITS,
  FINISH_PATTERNS,
  GRADIENT_DIRECTIONS,
  GRADIENT_DIRECTION_LABELS,
  GRADIENT_STOPS,
  findFinishPattern,
} from "@modovik/climb-contract/recolor/finish";
import Button from "../../../components/ui/Button.jsx";
import ColorField from "../../../components/ui/ColorField.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  CircleHalf,
  GameController,
  LinkSimple,
  Minus,
  Plus,
  Rainbow,
  Shapes,
  Sparkle,
} from "../../../components/ui/icons.jsx";
import { V1Field, V1Fine, V1Gallery } from "../../../components/ui/v1/index.js";
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import { StudioButton } from "../finish/FinishField.jsx";
import {
  FINISH_IMAGE_ACCEPT,
  saveFinishImage,
} from "../finish/finish-assets.js";
import { BUILDING_SWATCHES, percentText } from "./building-text.js";
import { buildingWallPlate } from "./building-studio.js";
import { AssetPicture, Chip, useFilePick } from "./building-v1-bits.jsx";
import { tr, useTr } from "../../../locales/ui.js";

/* Эффекты цвета по развёртке листа — как у прежнего поля здания. */
const SHEET_EFFECTS = Object.freeze([
  "solid",
  "gradient",
  "rainbow",
  "shimmer",
]);
/* Эффекты, что стоят плитками галереи (у прочих — свой орган в «Тонкой настройке»). */
const TILE_EFFECTS = Object.freeze({
  rainbow: { label: "Радуга", icon: Rainbow },
  shimmer: { label: "Перелив", icon: Sparkle },
});
const FINISHES = Object.freeze(["pattern", "image", "gradient"]);

/** Какая плитка галереи отмечена у отделки `settings` (или `null`: свой ровный цвет — кружком цвета, а не плиткой). */
export function finishTileOf(settings) {
  if (!settings) return null;
  if (settings.mode === "pattern")
    return `pattern:${findFinishPattern(settings.pattern?.id).id}`;
  if (settings.mode === "colour") {
    const mode = normalizeColourEffect(settings.look).mode;
    return TILE_EFFECTS[mode] ? mode : null;
  }
  if (settings.mode === "image") return settings.image?.asset ? "image" : null;
  return settings.mode;
}

/** Что стоит у отделки — подписью строки: «Как в игре», «Свой цвет», «Узор · Кирпич»… */
export function finishText(settings) {
  const tile = finishTileOf(settings);
  if (!settings) return "";
  if (settings.mode === "building") return tr("Как у всего здания");
  if (settings.mode === "standard") return tr("Как в игре");
  if (settings.mode === "pattern")
    return `${tr("Узор")} · ${tr(findFinishPattern(settings.pattern?.id).label)}`;
  if (settings.mode === "gradient") return tr("Градиент");
  if (settings.mode === "image") return tr("Своя картинка");
  if (TILE_EFFECTS[tile]) return tr(TILE_EFFECTS[tile].label);
  return tr("Свой цвет");
}

/* Следующий цвет перехода — не повторяет соседей (как у прежнего поля). */
const nextStop = (stops) =>
  BUILDING_SWATCHES.find((colour) => !stops.includes(colour)) ||
  BUILDING_SWATCHES[stops.length % BUILDING_SWATCHES.length];

/* Готовые градиенты — плитками с их же цветами (снизу вверх, как в каталоге). */
const GRADIENT_FILLS = Object.freeze(
  FINISH_GRADIENTS.map((item) => ({
    id: item.id,
    label: item.label,
    colours: item.colours,
    fill: `linear-gradient(0deg, ${item.colours.join(", ")})`,
  })),
);

export function PatternFine({ pattern, onChange }) {
  useTr();
  return (
    <>
      {["Основа", "Узор", "Детали"].map((name, index) => (
        <ColorField
          key={name}
          label={tr(name)}
          value={pattern.colours[index]}
          swatches={BUILDING_SWATCHES}
          editable
          onChange={(colour) =>
            onChange(
              {
                pattern: {
                  ...pattern,
                  colours: pattern.colours.map((item, at) =>
                    at === index ? colour : item,
                  ),
                },
              },
              `Узор: ${name.toLowerCase()}`,
            )
          }
        />
      ))}
      <Slider
        label={tr("Масштаб")}
        value={pattern.scale}
        min={FINISH_LIMITS.scale[0]}
        max={FINISH_LIMITS.scale[1]}
        step={5}
        format={percentText}
        onChange={(scale) =>
          onChange({ pattern: { ...pattern, scale } }, "Узор: масштаб")
        }
      />
    </>
  );
}

export function GradientFine({ gradient, onChange }) {
  useTr();
  const stops = gradient.colours;
  const matching = GRADIENT_FILLS.find(
    (item) => item.colours.join() === stops.join(),
  );
  return (
    <>
      <V1Gallery
        label={tr("Готовые градиенты")}
        fit="cover"
        items={GRADIENT_FILLS.map((item) => ({
          id: item.id,
          label: tr(item.label),
          image: <Chip fill={item.fill} />,
        }))}
        value={matching?.id ?? null}
        onChange={(id) => {
          const item = GRADIENT_FILLS.find((entry) => entry.id === id);
          if (item)
            onChange(
              { gradient: { ...gradient, colours: [...item.colours] } },
              "Градиент",
            );
        }}
      />
      {stops.map((colour, index) => (
        <ColorField
          key={index}
          label={tr(`Цвет ${index + 1}`)}
          value={colour}
          swatches={BUILDING_SWATCHES}
          editable
          onChange={(next) =>
            onChange(
              {
                gradient: {
                  ...gradient,
                  colours: stops.map((item, at) =>
                    at === index ? next : item,
                  ),
                },
              },
              "Градиент: цвет",
            )
          }
        />
      ))}
      <V1Field wide>
        {stops.length < GRADIENT_STOPS[1] ? (
          <Button
            size="sm"
            variant="ghost"
            icon={<Plus aria-hidden="true" />}
            onClick={() =>
              onChange(
                {
                  gradient: {
                    ...gradient,
                    colours: [...stops, nextStop(stops)],
                  },
                },
                "Градиент: цвет",
              )
            }
          >
            {tr("Добавить цвет")}
          </Button>
        ) : null}
        {stops.length > GRADIENT_STOPS[0] ? (
          <Button
            size="sm"
            variant="ghost"
            icon={<Minus aria-hidden="true" />}
            onClick={() =>
              onChange(
                { gradient: { ...gradient, colours: stops.slice(0, -1) } },
                "Градиент: цвет",
              )
            }
          >
            {tr("Убрать цвет")}
          </Button>
        ) : null}
      </V1Field>
      <SegmentedControl
        label={tr("Направление градиента")}
        size="sm"
        value={gradient.direction}
        options={GRADIENT_DIRECTIONS.map((direction) => ({
          value: direction,
          label: tr(GRADIENT_DIRECTION_LABELS[direction]),
        }))}
        onChange={(direction) =>
          onChange(
            { gradient: { ...gradient, direction } },
            "Градиент: направление",
          )
        }
      />
    </>
  );
}

export function ImageFine({ image, onChange }) {
  useTr();
  return (
    <>
      {!image.animation ? (
        <SegmentedControl
          label={tr("Подгонка")}
          size="sm"
          value={image.fit}
          options={FINISH_FITS.map((fit) => ({
            value: fit,
            label: tr(FINISH_FIT_LABELS[fit]),
          }))}
          onChange={(fit) =>
            onChange({ image: { ...image, fit } }, "Картинка: как лечь")
          }
        />
      ) : null}
      {image.fit === "tile" && !image.animation ? (
        <Slider
          label={tr("Масштаб")}
          value={image.scale}
          min={FINISH_LIMITS.scale[0]}
          max={FINISH_LIMITS.scale[1]}
          step={5}
          format={percentText}
          onChange={(scale) =>
            onChange({ image: { ...image, scale } }, "Картинка: масштаб")
          }
        />
      ) : null}
      <ColorField
        label={tr("Подкрасить")}
        value={image.tint}
        swatches={BUILDING_SWATCHES}
        editable
        onChange={(tint) =>
          onChange(
            { image: { ...image, tint, strength: image.strength || 50 } },
            "Картинка: подкраска",
          )
        }
      />
      <Slider
        label={tr("Сила подкраски")}
        value={image.strength}
        min={FINISH_LIMITS.strength[0]}
        max={FINISH_LIMITS.strength[1]}
        format={percentText}
        onChange={(strength) =>
          onChange(
            { image: { ...image, strength } },
            "Картинка: сила подкраски",
          )
        }
      />
    </>
  );
}

/**
 * Своя картинка отделки из файла (плитка «+ Своя картинка»): та же запись, что у прежнего поля, — `{ mode: "image", image }`.
 * Ответ — `useFilePick`: `node` поставить в тело строки, `open()` — выбор файла.
 */
export function useFinishPicture(image, onChange, onNotice) {
  return useFilePick(
    FINISH_IMAGE_ACCEPT,
    async (file) => {
      try {
        const saved = await saveFinishImage(file);
        const { animation: _previous, ...rest } = image || {};
        onChange(
          { mode: "image", image: { ...rest, ...saved } },
          "Своя картинка",
        );
      } catch (error) {
        onNotice?.(String(error?.message || error), "error");
      }
    },
    tr("Своя картинка"),
  );
}

/**
 * Отделка части или всего здания в раскрытой строке.
 * - `id` — `building` или часть (`walls`, `roof`…); `title` — имя на языке окна; `settings` — `project.building` или `project.parts[id]`.
 * - `inherit` — у части есть «Как у всего здания»; `ownPicture` — первая плитка «+ Своя картинка» (у «Всё сразу» она в «Готовом виде»).
 * - `label` — подпись галереи; `fine` — `false`: без своего блока «Тонкая настройка» (органы — прямо, внутри чужого блока);
 *   `swatches` — `false`: без кружков цвета (у «Всё сразу» свой цвет на всё здание стоит выше).
 */
export function FinishV1({
  place,
  id,
  title,
  settings,
  project,
  inherit = false,
  ownPicture = true,
  label,
  fine = true,
  swatches = true,
  onChange,
  onNotice,
  onWallPlace = null,
}) {
  useTr();
  const look = normalizeColourEffect(settings.look);
  const colourOn = settings.mode === "colour";
  const tile = finishTileOf(settings);
  const picker = useFinishPicture(settings.image, onChange, onNotice);
  /* Плитки — данные один раз на редактор; подписи — на языке окна в месте отрисовки. */
  const tiles = useMemo(
    () => [
      ...(inherit
        ? [{ id: "building", label: "Как у всего здания", icon: LinkSimple }]
        : []),
      { id: "standard", label: "Как в игре", icon: GameController },
      { id: "gradient", label: "Градиент", icon: CircleHalf },
      ...Object.entries(TILE_EFFECTS).map(([key, item]) => ({
        id: key,
        ...item,
      })),
      ...FINISH_PATTERNS.map((item) => ({
        id: `pattern:${item.id}`,
        label: item.label,
        icon: Shapes,
      })),
    ],
    [inherit],
  );
  const items = [
    ...(settings.image?.asset
      ? [
          {
            id: "image",
            label: settings.image.name || tr("Своя картинка"),
            image: <AssetPicture asset={settings.image.asset} />,
          },
        ]
      : []),
    ...tiles.map(({ icon: Icon, ...item }) => ({
      ...item,
      label: tr(item.label),
      icon: <Icon aria-hidden="true" />,
    })),
  ];
  const choose = (next) => {
    if (next.startsWith("pattern:")) {
      const pattern = findFinishPattern(next.slice(8));
      const same =
        settings.mode === "pattern" && settings.pattern?.id === pattern.id;
      onChange(
        {
          mode: "pattern",
          pattern: {
            id: pattern.id,
            colours: same ? settings.pattern.colours : [...pattern.colours],
            scale: settings.pattern?.scale ?? 100,
          },
        },
        `${title}: отделка`,
      );
      return;
    }
    if (TILE_EFFECTS[next]) {
      onChange(
        {
          mode: "colour",
          look: normalizeColourEffect({ ...look, mode: next }),
        },
        `${title}: отделка`,
      );
      return;
    }
    onChange({ mode: next }, `${title}: отделка`);
  };
  const paint = (colour) => {
    if (!colour) return;
    onChange(
      {
        mode: "colour",
        look: normalizeColourEffect({
          ...look,
          mode: colourOn && look.mode !== "solid" ? look.mode : "solid",
          colour,
        }),
      },
      `${title}: цвет`,
    );
  };
  const studio = {
    id: `building:${place}:${id}:sheet`,
    title: `${tr("Здание")} · ${title}`,
    scene: buildingInventory(place)?.scenes?.[0]?.url,
    match:
      id === "building"
        ? (info) => BUILDING_PART_IDS.includes(info.group)
        : (info) => info.group === id,
    path: id === "building" ? ["building"] : ["parts", id],
    ...(onWallPlace
      ? {
          wallPlate: (wall) =>
            buildingWallPlate({ place, project, wall, onPlace: onWallPlace }),
        }
      : {}),
  };
  const organs = (
    <>
      {colourOn ? (
        <V1Field wide>
          <ColourEffectField
            label={tr("Цвет")}
            subject={title}
            value={settings.look}
            swatches={BUILDING_SWATCHES}
            modes={SHEET_EFFECTS}
            directionLabels={{
              along: tr("Вдоль листа"),
              across: tr("Поперёк листа"),
              height: tr("Снизу вверх"),
            }}
            hints={{
              shimmer: tr(
                "Оттенки гуляют вокруг цвета, как у перламутра. В игре перелив неподвижный.",
              ),
            }}
            onChange={(next, step) => onChange({ look: next }, step)}
          />
        </V1Field>
      ) : null}
      {settings.mode === "pattern" ? (
        <PatternFine pattern={settings.pattern} onChange={onChange} />
      ) : null}
      {settings.mode === "gradient" ? (
        <GradientFine gradient={settings.gradient} onChange={onChange} />
      ) : null}
      {settings.mode === "image" && settings.image?.asset ? (
        <ImageFine image={settings.image} onChange={onChange} />
      ) : null}
      {FINISHES.includes(settings.mode) ? (
        <Slider
          label={tr("Светотень листа")}
          value={settings.shade}
          min={FINISH_LIMITS.shade[0]}
          max={FINISH_LIMITS.shade[1]}
          format={percentText}
          onChange={(shade) => onChange({ shade }, `${title}: детали основы`)}
        />
      ) : null}
      <V1Field label={tr("Студия")} wide>
        <StudioButton
          studio={studio}
          label={title}
          mode={settings.mode}
          image={settings.image}
          onChange={onChange}
          onNotice={onNotice}
          title={tr("Нарисовать в студии")}
          caption={tr("Кисть, слои, текст")}
        />
      </V1Field>
    </>
  );
  return (
    <>
      {picker.node}
      <V1Gallery
        label={label ?? tr("Отделка")}
        fit="cover"
        own={
          ownPicture
            ? {
                label: tr("Своя картинка"),
                onClick: picker.open,
                disabled: picker.busy,
              }
            : null
        }
        items={items}
        value={tile}
        onChange={choose}
      />
      {swatches ? (
        <V1Field label={tr("Цвет")}>
          <ColorSwatches
            label={`${title} · ${tr("Цвет")}`}
            colours={BUILDING_SWATCHES}
            value={colourOn ? look.colour : null}
            onChange={paint}
          />
        </V1Field>
      ) : null}
      {fine ? (
        <V1Fine columns={1} defaultOpen>
          {organs}
        </V1Fine>
      ) : (
        organs
      )}
    </>
  );
}
