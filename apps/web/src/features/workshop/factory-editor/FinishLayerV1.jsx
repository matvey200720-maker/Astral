/*
 * Отделка поверхности в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа) — тело
 * раскрытой строки слоя у Завода, Ангара и Маппинга (парковка).
 *
 * Прежнее поле (`finish/FinishField.jsx`) не тронуто: здесь те же режимы и те же правки работы (`onChange(patch, шаг)`), разложенные
 * по-V1. Галерея «Отделка»: первая плитка «+ своя картинка» (выбор файла), дальше «Как в игре», наследование («Как у корпусов»),
 * вид мода, режимы редактора (радуга, разноцветные), градиент и узоры — плитками настоящих пикселей узора (та же функция, что
 * пишет листы установщик). Цвет — строкой образцов. Своя картинка — рамкой, градиент — готовыми плитками и цветами. Мелкое —
 * в «Тонкой настройке»: светотень листа, цвета и масштаб узора, подгонка и подкраска картинки, направление градиента. «Студия» —
 * строкой, как в прежнем поле.
 *
 * Тяжёлого при отрисовке нет: плитки узоров рисуются один раз на узор и цвета (`PatternThumb`, `memo`), и всё тело живёт, только
 * пока строка раскрыта.
 */

import { memo, useEffect, useRef, useState } from "react";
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
  patternTile,
} from "@modovik/climb-contract/recolor/finish";
import Button from "../../../components/ui/Button.jsx";
import ColorField from "../../../components/ui/ColorField.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import SurfacePicture from "../../../components/ui/SurfacePicture.jsx";
import {
  Buildings,
  CircleHalf,
  Cube,
  GameController,
  LinkSimple,
  PaintBucket,
  Plus,
  Sparkle,
  SquaresFour,
  Trash,
} from "../../../components/ui/icons.jsx";
import { V1Field, V1Fine, V1Gallery } from "../../../components/ui/v1/index.js";
import { StudioButton } from "../finish/FinishField.jsx";
import {
  FINISH_IMAGE_ACCEPT,
  saveFinishImage,
} from "../finish/finish-assets.js";
import { useHangarEmblemUrl } from "../hangar-editor/hangar-emblem.js";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";

/* «100 %» — с неразрывным пробелом (п. 18 `design-qa.md`). */
const percent = (value) => `${Math.round(value)}\u00a0%`;

/* Узел во всю плитку или миниатюру строки. */
const FILL = Object.freeze({ display: "block", width: "100%", height: "100%" });

/* Значок режима — как у строк прежнего поля; у прочих режимов редактора — ведёрко. */
const MODE_ICONS = Object.freeze({
  rainbow: Sparkle,
  classic: SquaresFour,
  buildings: Buildings,
  gradient: CircleHalf,
});
const modeIcon = (mode) => {
  const Icon = MODE_ICONS[mode] || PaintBucket;
  return <Icon aria-hidden="true" />;
};

const FINISH_MODES = new Set(["pattern", "image", "gradient"]);
const PATTERN = "pattern:";
const TILE = 48;

/** Квадрат цвета — миниатюра строки или плитки. */
export const ColourChip = ({ colour }) => (
  <span style={{ ...FILL, background: colour }} aria-hidden="true" />
);

/* Полоса градиента снизу вверх — его настоящие цвета. */
const GradientChip = ({ colours }) => (
  <span
    style={{
      ...FILL,
      background: `linear-gradient(0deg, ${colours.join(", ")})`,
    }}
    aria-hidden="true"
  />
);

/**
 * Плитка узора: настоящие пиксели узора в его цветах (`patternTile`, как у установщика). Рисуется один раз на узор и цвета;
 * `tone` — цвета через запятую.
 */
export const PatternThumb = memo(function PatternThumb({ id, tone }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const context = canvasRef.current?.getContext?.("2d");
    if (!context || typeof ImageData === "undefined") return;
    const rgba = patternTile(
      { id, colours: tone.split(","), scale: 100 },
      TILE,
    );
    context.putImageData(new ImageData(rgba, TILE, TILE), 0, 0);
  }, [id, tone]);
  return (
    <canvas
      ref={canvasRef}
      width={TILE}
      height={TILE}
      style={FILL}
      aria-hidden="true"
    />
  );
});

/* Имя режима из таблицы редактора `[[режим, подпись]]`. */
const modeLabel = (modes, mode) =>
  modes.find(([value]) => value === mode)?.[1] || "";

/**
 * Голова строки отделки: подпись того, что стоит, миниатюра и цвет справа. `icon` — значок поверхности, пока своего вида нет.
 * Дёшево: без снимков и без нормализации работы.
 */
export function finishRowLook({
  settings,
  modes,
  base = "standard",
  baseLabel = "Как в игре",
  inherit = null,
  icon = null,
}) {
  const mode = settings?.mode;
  if (mode === "colour")
    return {
      meta: tr(modeLabel(modes, mode) || "Свой цвет"),
      thumb: <ColourChip colour={settings.colour} />,
      swatch: settings.colour,
    };
  if (mode === "pattern") {
    const pattern = findFinishPattern(settings.pattern?.id);
    const colours = settings.pattern?.colours || pattern.colours;
    return {
      meta: `${tr("Узор")} · ${tr(pattern.label)}`,
      thumb: <PatternThumb id={pattern.id} tone={colours.join(",")} />,
      swatch: null,
    };
  }
  if (mode === "gradient")
    return {
      meta: tr("Градиент"),
      thumb: <GradientChip colours={settings.gradient.colours} />,
      swatch: null,
    };
  if (mode === "image")
    return { meta: tr("Своя картинка"), thumb: icon, swatch: null };
  if (mode === base) return { meta: tr(baseLabel), thumb: icon, swatch: null };
  if (inherit && mode === inherit.mode)
    return { meta: tr(inherit.label), thumb: icon, swatch: null };
  return { meta: tr(modeLabel(modes, mode)), thumb: icon, swatch: null };
}

/* Цвета градиента: кружок на каждый цвет, «+», правка взятого и «Убрать». Устройство — как у прежнего поля (`GradientControls`). */
function GradientStops({ gradient, swatches, onChange }) {
  useTr();
  const [active, setActive] = useState(0);
  const stops = gradient.colours;
  const index = Math.min(active, stops.length - 1);
  const next = () =>
    swatches.find((colour) => !stops.includes(colour)) ||
    swatches[stops.length % swatches.length] ||
    "#ffffff";
  return (
    <div className="fx-stops">
      <div
        className="fx-stop-row"
        role="group"
        aria-label={tr("Цвета градиента")}
      >
        {stops.map((colour, position) => (
          <button
            type="button"
            key={`${position}-${colour}`}
            className={`fx-stop${position === index ? " is-active" : ""}`}
            style={{ background: colour }}
            aria-pressed={position === index}
            aria-label={trFill("Цвет {0}: {1}", position + 1, colour)}
            title={trFill("Цвет {0}", position + 1)}
            onClick={() => setActive(position)}
          />
        ))}
        {stops.length < GRADIENT_STOPS[1] && (
          <button
            type="button"
            className="fx-stop is-add"
            aria-label={tr("Добавить цвет")}
            title={tr("Добавить цвет")}
            onClick={() => {
              onChange(
                { gradient: { ...gradient, colours: [...stops, next()] } },
                "Градиент: цвет",
              );
              setActive(stops.length);
            }}
          >
            <Plus />
          </button>
        )}
      </div>
      <ColorField
        label={trFill("Цвет {0}", index + 1)}
        value={stops[index]}
        swatches={swatches}
        editable
        onChange={(colour) =>
          onChange(
            {
              gradient: {
                ...gradient,
                colours: stops.map((item, position) =>
                  position === index ? colour : item,
                ),
              },
            },
            "Градиент: цвет",
          )
        }
      />
      {stops.length > GRADIENT_STOPS[0] && (
        <Button
          variant="ghost"
          size="sm"
          icon={<Trash />}
          onClick={() => {
            onChange(
              {
                gradient: {
                  ...gradient,
                  colours: stops.filter((_, position) => position !== index),
                },
              },
              "Градиент: цвет",
            );
            setActive(Math.max(0, index - 1));
          }}
        >
          {tr("Убрать цвет")}
        </Button>
      )}
    </div>
  );
}

/**
 * Тело строки отделки.
 * - `label` — имя поверхности для шагов истории («Корпуса», «Крыши»); `settings` — её настройки в работе (`mode`, `colour`, `pattern`,
 *   `image`, `gradient`, `shade`); `modes` — `[[режим, подпись]]` редактора; `onChange(patch, шаг)` — та же правка, что у прежнего поля.
 * - `base` / `baseLabel` — исходный облик («standard» / «Как в игре», у маппинга «stock»); `inherit` — `{ mode, label }` наследования.
 * - `hints` — подсказки режимов (плиткам); `shadeLabel` — имя светотени листа; `studio` — холст «Студии» (как у прежнего поля).
 * - `colourLabel` — имя ряда цвета; `fine` — свои пункты «Тонкой настройки» (наклейки контейнеров), `children` — под цветом.
 */
export default function FinishLayerV1({
  label,
  settings,
  modes,
  swatches,
  onChange,
  base = "standard",
  baseLabel = "Как в игре",
  inherit = null,
  hints = {},
  shadeLabel = "Детали основы",
  studio = null,
  colourLabel = "Цвет",
  fine = null,
  onNotice = null,
  children = null,
}) {
  useTr();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const mode = settings.mode;
  const has = (value) => modes.some(([item]) => item === value);
  const image = settings.image;
  const url = useHangarEmblemUrl(has("image") ? image.asset || "" : "");
  /* «×» у своей картинки — к тому, с чего начинают: наследование, иначе исходный облик. */
  const back =
    inherit && has(inherit.mode)
      ? { mode: inherit.mode, label: inherit.label }
      : has(base)
        ? { mode: base, label: baseLabel }
        : null;
  const hint = (value) => (hints[value] ? tr(hints[value]) : undefined);

  async function take(file) {
    if (!file) return;
    setBusy(true);
    try {
      const saved = await saveFinishImage(file);
      const { animation: _previous, ...rest } = image;
      onChange(
        { mode: "image", image: { ...rest, ...saved } },
        "Своя картинка",
      );
    } catch (error) {
      onNotice?.(String(error?.message || error));
    } finally {
      setBusy(false);
    }
  }

  /* Плитки: наследование, исходный облик, вид мода, режимы редактора, своя картинка (если уже есть), градиент, узоры. */
  const patternId = findFinishPattern(settings.pattern?.id).id;
  const items = [
    inherit &&
      has(inherit.mode) && {
        id: inherit.mode,
        label: tr(inherit.label),
        icon: <LinkSimple aria-hidden="true" />,
        title: hint(inherit.mode),
      },
    has(base) && {
      id: base,
      label: tr(baseLabel),
      icon: <GameController aria-hidden="true" />,
      title: hint(base),
    },
    has("mod") && {
      id: "mod",
      label: tr(modeLabel(modes, "mod")),
      icon: <Cube aria-hidden="true" />,
      title: hint("mod"),
    },
    ...modes
      .filter(
        ([value]) =>
          value !== base &&
          value !== inherit?.mode &&
          value !== "mod" &&
          value !== "colour" &&
          !FINISH_MODES.has(value),
      )
      .map(([value, text]) => ({
        id: value,
        label: tr(text),
        icon: modeIcon(value),
        title: hint(value),
      })),
    has("image") &&
      image.asset && {
        id: "image",
        label: tr("Своя картинка"),
        image: url || undefined,
        icon: url ? undefined : modeIcon("image"),
        title: hint("image"),
      },
    has("gradient") && {
      id: "gradient",
      label: tr("Градиент"),
      image: <GradientChip colours={settings.gradient.colours} />,
      title: hint("gradient"),
    },
    ...(has("pattern")
      ? FINISH_PATTERNS.map((pattern) => ({
          id: `${PATTERN}${pattern.id}`,
          label: tr(pattern.label),
          title: `${tr("Узор")}: ${tr(pattern.label)}`,
          image: (
            <PatternThumb
              id={pattern.id}
              tone={(pattern.id === patternId
                ? settings.pattern.colours
                : pattern.colours
              ).join(",")}
            />
          ),
        }))
      : []),
  ].filter(Boolean);
  const value =
    mode === "pattern"
      ? `${PATTERN}${patternId}`
      : mode === "colour"
        ? null
        : mode;
  const pick = (id) => {
    if (id.startsWith(PATTERN)) {
      const picked = findFinishPattern(id.slice(PATTERN.length));
      const same = picked.id === patternId;
      onChange(
        {
          mode: "pattern",
          pattern: {
            id: picked.id,
            colours: same ? [...settings.pattern.colours] : [...picked.colours],
            scale: settings.pattern.scale,
          },
        },
        `${label}: узор`,
      );
      return;
    }
    onChange({ mode: id }, `${label}: отделка`);
  };

  /* Тонкая настройка: только пункты взятого режима. */
  const fineItems = [
    FINISH_MODES.has(mode) && shadeLabel && (
      <Slider
        key="shade"
        label={tr(shadeLabel)}
        value={settings.shade}
        min={FINISH_LIMITS.shade[0]}
        max={FINISH_LIMITS.shade[1]}
        format={percent}
        editable
        onChange={(shade) => onChange({ shade }, `${label}: детали основы`)}
      />
    ),
    ...(mode === "pattern"
      ? [
          <Slider
            key="scale"
            label={tr("Масштаб")}
            value={settings.pattern.scale}
            min={FINISH_LIMITS.scale[0]}
            max={FINISH_LIMITS.scale[1]}
            step={5}
            format={percent}
            editable
            onChange={(scale) =>
              onChange(
                { pattern: { ...settings.pattern, scale } },
                "Узор: масштаб",
              )
            }
          />,
          ...[tr("Основа"), tr("Узор"), tr("Детали")].map((name, index) => (
            <V1Field key={`pattern-${index}`} wide>
              <ColorField
                label={name}
                value={settings.pattern.colours[index]}
                swatches={swatches}
                editable
                onChange={(colour) =>
                  onChange(
                    {
                      pattern: {
                        ...settings.pattern,
                        colours: settings.pattern.colours.map((item, at) =>
                          at === index ? colour : item,
                        ),
                      },
                    },
                    `Узор: ${name.toLowerCase()}`,
                  )
                }
              />
            </V1Field>
          )),
        ]
      : []),
    ...(mode === "image" && image.asset
      ? [
          <Slider
            key="strength"
            label={tr("Сила подкраски")}
            value={image.strength}
            min={FINISH_LIMITS.strength[0]}
            max={FINISH_LIMITS.strength[1]}
            format={percent}
            editable
            onChange={(strength) =>
              onChange(
                { image: { ...image, strength } },
                "Картинка: сила подкраски",
              )
            }
          />,
          image.fit === "tile" && (
            <Slider
              key="image-scale"
              label={tr("Масштаб")}
              value={image.scale}
              min={FINISH_LIMITS.scale[0]}
              max={FINISH_LIMITS.scale[1]}
              step={5}
              format={percent}
              editable
              onChange={(scale) =>
                onChange({ image: { ...image, scale } }, "Картинка: масштаб")
              }
            />
          ),
          <V1Field key="fit" wide>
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
          </V1Field>,
          <V1Field key="tint" wide>
            <ColorField
              label={tr("Подкрасить")}
              value={image.tint}
              swatches={swatches}
              editable
              onChange={(tint) =>
                onChange(
                  { image: { ...image, tint, strength: image.strength || 50 } },
                  "Картинка: подкраска",
                )
              }
            />
          </V1Field>,
        ]
      : []),
    mode === "gradient" && (
      <V1Field key="direction" wide>
        <SegmentedControl
          label={tr("Направление градиента")}
          size="sm"
          value={settings.gradient.direction}
          options={GRADIENT_DIRECTIONS.map((direction) => ({
            value: direction,
            label: tr(GRADIENT_DIRECTION_LABELS[direction]),
          }))}
          onChange={(direction) =>
            onChange(
              { gradient: { ...settings.gradient, direction } },
              "Градиент: направление",
            )
          }
        />
      </V1Field>
    ),
    ...(Array.isArray(fine) ? fine : [fine]),
  ].filter(Boolean);
  const gradientNow = FINISH_GRADIENTS.find(
    (item) => item.colours.join() === settings.gradient.colours.join(),
  );

  return (
    <>
      {has("image") ? (
        <input
          ref={input}
          type="file"
          accept={FINISH_IMAGE_ACCEPT}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            take(file);
          }}
        />
      ) : null}
      <V1Gallery
        label={tr("Отделка")}
        fit="cover"
        own={
          has("image")
            ? {
                label: tr("своя картинка"),
                title: tr(
                  "Любая картинка — с Pinterest, своя фотография, логотип. PNG, JPEG или WebP до 8 МБ.",
                ),
                disabled: busy,
                onClick: () => input.current?.click(),
              }
            : null
        }
        items={items}
        value={value}
        onChange={pick}
      />
      {has("colour") ? (
        <V1Field label={tr(colourLabel)}>
          <ColorSwatches
            label={`${tr(label)}: ${tr("цвет")}`}
            colours={swatches}
            value={mode === "colour" ? settings.colour : null}
            onChange={(colour) =>
              colour &&
              onChange(
                mode === "colour" ? { colour } : { mode: "colour", colour },
                `${label}: цвет`,
              )
            }
          />
        </V1Field>
      ) : null}
      {mode === "image" ? (
        <SurfacePicture
          label={tr("Своя картинка")}
          src={url}
          aspect={
            image.width && image.height ? image.width / image.height : 16 / 9
          }
          fit="contain"
          caption={
            image.asset
              ? `${image.name || tr("Своя картинка")} · ${image.width} × ${image.height}`
              : ""
          }
          empty={tr("Своя картинка")}
          accept={FINISH_IMAGE_ACCEPT}
          busy={busy}
          dropSelf
          onFile={take}
          onClear={
            back
              ? () =>
                  onChange({ mode: back.mode }, `${label}: ${tr(back.label)}`)
              : null
          }
          clearLabel={back ? tr(back.label) : ""}
        />
      ) : null}
      {mode === "gradient" ? (
        <>
          <V1Gallery
            label={tr("Готовые градиенты")}
            fit="cover"
            items={FINISH_GRADIENTS.map((item) => ({
              id: item.id,
              label: tr(item.label),
              image: <GradientChip colours={item.colours} />,
            }))}
            value={gradientNow?.id ?? null}
            onChange={(id) => {
              const item = FINISH_GRADIENTS.find((entry) => entry.id === id);
              if (item)
                onChange(
                  {
                    gradient: {
                      ...settings.gradient,
                      colours: [...item.colours],
                    },
                  },
                  "Градиент",
                );
            }}
          />
          <GradientStops
            gradient={settings.gradient}
            swatches={swatches}
            onChange={onChange}
          />
        </>
      ) : null}
      {children}
      {fineItems.length ? (
        <V1Fine count={fineItems.length} columns={2} defaultOpen>
          {fineItems}
        </V1Fine>
      ) : null}
      {studio && has("image") ? (
        <V1Field label={tr("Студия")}>
          <StudioButton
            studio={studio}
            label={label}
            mode={mode}
            image={image}
            onChange={onChange}
            onNotice={onNotice}
            title={tr("Нарисовать в студии")}
            caption={tr("Кисть, слои, текст")}
          />
        </V1Field>
      ) : null}
    </>
  );
}
