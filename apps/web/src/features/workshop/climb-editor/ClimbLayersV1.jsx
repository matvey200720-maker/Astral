/*
 * Залазы в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/climbs/V1*.png`). Прежние панели (`ClimbInspector`, `ClimbPresets`) не тронуты: этот вид включает
 * `workshopV1Enabled()` у входа в `ClimbCustomizer`.
 *
 * Слои: «Всё сразу» (все метки одним цветом, готовые залазы плитками, размер всех меток), «Метки» — десять строк (вид галереей с
 * «+ своя картинка», цвет, надпись, тонкая настройка: размер метки и своя картинка), «Все метки» — градиент и обводка, шрифт набора,
 * размер и чёткость. Строка раскрывается вниз на месте; открытая строка метки — метка в кадре: щелчок по плитке набора раскрывает её
 * строку. Шаблонов нет: готовые залазы — галерея во «Всё сразу». Метка мода в «⋯» — «Скрыть» / «Показать», выключателей у строк нет.
 * Состояние и правки — прежние (`onPatchStyle`, `onPatchMarker`, `onPatchTexture`, `commit` редактора); своё здесь — только вид.
 */

import { useMemo, useRef } from "react";
import {
  CLIMB_FONTS,
  CLIMB_LIMITS,
  CLIMB_PRESETS,
  CLIMB_SLOTS,
  CLIMB_TEXTURE_SIZES,
  CLIMB_TEXT_SUGGESTIONS,
  CLIMB_VARIANTS,
  applyClimbPreset,
  climbMarkerColours,
  climbVariant,
  createDefaultClimbDesign,
  findClimbSlot,
} from "@modovik/climb-contract";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import SwitchLine from "../../../components/ui/SwitchLine.jsx";
import TextField from "../../../components/ui/TextField.jsx";
import {
  ArrowUp,
  ArrowsOutSimple,
  ImageSquare,
  Palette,
  Swatches,
  TextAa,
  TextT,
} from "../../../components/ui/icons.jsx";
import {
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
import FontSources from "../emblem/FontSources.jsx";
import { ownFontStack } from "../emblem/own-font.js";
import {
  BLANK_NOTE,
  CLIMB_FILL_SWATCHES,
  FITS,
  IMAGE_ACCEPT,
  OUTLINE_SWATCHES,
  ROTATIONS,
  STOCK_BRIGHTNESS,
  TWINS,
} from "./ClimbInspector.jsx";
import { presetStrip } from "./ClimbPresets.jsx";
import { climbCssFont } from "./climb-fonts.js";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";
import { pluralWord } from "../../../plural.js";

/* Метки и набор как в моде: с ними сверяется «есть правки» и «Вернуть как было». */
const STOCK = createDefaultClimbDesign();
const SLOT_IDS = new Set(CLIMB_SLOTS.map((slot) => slot.id));
const LOOK_KEYS = Object.freeze([
  "gradient",
  "fill2",
  "outline",
  "outlineWidth",
  "glow",
  "opacity",
]);

/* «426 мест» — форма слова по правилу языка окна, как у мест укрытий в прострелах. */
const placesText = (count) =>
  `${count} ${pluralWord(count, [tr("место"), tr("места"), tr("мест")])}`;

/** Выделение в кадре: метка — одна из десяти плиток набора, её обводит тонкий контур; набор целиком — без подсветки. */
export const climbV1Selection = (open) =>
  SLOT_IDS.has(open) ? "outline" : "none";

/** Строка метки в списке слоёв: та, что в кадре. */
export const climbV1IsSlot = (id) => SLOT_IDS.has(id);

const same = (a, b) =>
  typeof a === "string" && typeof b === "string"
    ? a.toLowerCase() === b.toLowerCase()
    : a === b;

function markerChanged(slot, marker) {
  const stock = STOCK.markers[slot.id];
  return (
    !marker.enabled ||
    marker.variant !== stock.variant ||
    marker.scale !== stock.scale ||
    Boolean(marker.colors) ||
    Boolean(marker.image) ||
    (slot.text
      ? marker.label !== stock.label || marker.key !== stock.key
      : false)
  );
}

const lookChanged = (style) =>
  LOOK_KEYS.some((key) => !same(style[key], STOCK.style[key]));
const fontChanged = (style) => style.font !== STOCK.style.font;
const sizeChanged = (design) =>
  design.style.scale !== STOCK.style.scale ||
  design.style.brightness !== STOCK_BRIGHTNESS ||
  design.texture.size !== STOCK.texture.size;
/* Один цвет на все метки — нет градиента и своих цветов у меток. */
const oneColour = (design) =>
  !design.style.gradient &&
  CLIMB_SLOTS.every((slot) => !design.markers[slot.id].colors);

/* Быстрые слова метки: подписи клавиш — `<kbd>`, слова на стену — прописными, как их пишет мод. */
function Suggestions({ values, current, onPick, label, keys = false }) {
  return (
    <SegmentedControl
      className="climb-suggestions"
      label={label}
      size="sm"
      options={values.map((value) => ({
        value,
        label: keys ? (
          <kbd>{value}</kbd>
        ) : (
          <span data-audit-ignore="caps">{value}</span>
        ),
      }))}
      value={current}
      onChange={onPick}
    />
  );
}

/* Надпись метки: поля и быстрые слова, как у прежней «Надписи»; шрифт — общий, строкой «Шрифт набора». */
function MarkText({ slot, marker, variant, patch, onFont }) {
  useTr();
  const showLabel = variant.text === "label" || variant.text === "both";
  const showKey = variant.text === "key" || variant.text === "both";
  const asLines = variant.id === "lines";
  const suggestions = CLIMB_TEXT_SUGGESTIONS[slot.id];
  const setLabel = (value) =>
    patch({ label: value }, `Метка «${slot.label}»: надпись`, "label");
  const setKey = (value) =>
    patch(
      { key: value },
      `Метка «${slot.label}»: ${asLines ? tr("вторая строка") : tr("клавиша")}`,
      "key",
    );
  return (
    <>
      {showLabel ? (
        <>
          <TextField
            label={asLines ? tr("Первая строка") : tr("Надпись")}
            value={marker.label}
            maxLength={CLIMB_LIMITS.labelLength}
            spellCheck={false}
            onChange={setLabel}
          />
          <Suggestions
            label={tr("Быстрые надписи")}
            values={suggestions.label}
            current={marker.label}
            onPick={setLabel}
          />
        </>
      ) : null}
      {showKey ? (
        <>
          <TextField
            label={asLines ? tr("Вторая строка") : tr("Клавиша")}
            value={marker.key}
            maxLength={CLIMB_LIMITS.keyLength}
            spellCheck={false}
            onChange={setKey}
          />
          <Suggestions
            keys={!asLines}
            label={asLines ? tr("Быстрые слова") : tr("Быстрые клавиши")}
            values={suggestions.key}
            current={marker.key}
            onPick={setKey}
          />
        </>
      ) : null}
      <ActionRows
        actions={[{ id: "font", label: tr("Шрифт набора"), onClick: onFont }]}
      />
    </>
  );
}

/* Своя картинка метки: как ложится, кадр, подкраска, фон и поворот — те же числа, что у прежней «Своей картинки». */
function PictureFine({ slot, image, asset, picture, patch }) {
  useTr();
  const patchImage = (values, label, path) =>
    patch({ image: { ...image, ...values } }, label, `image.${path}`);
  return (
    <>
      {asset ? (
        <p className="fx-hint">
          {picture?.state === "ready"
            ? `${asset.name} · ${picture.width}×${picture.height}`
            : asset.name}
        </p>
      ) : null}
      <V1Field label={tr("Как картинка ложится в метку")} wide>
        <SegmentedControl
          label={tr("Как картинка ложится в метку")}
          size="sm"
          options={FITS.map((item) => ({
            value: item.value,
            label: tr(item.label),
          }))}
          value={image.fit}
          onChange={(fit) =>
            patchImage(
              { fit },
              fit === "cover"
                ? tr("Картинка заполняет метку")
                : tr("Картинка вписана в метку"),
              "fit",
            )
          }
        />
      </V1Field>
      <Slider
        label={tr("Увеличение")}
        value={image.zoom}
        min={CLIMB_LIMITS.zoom.min}
        max={CLIMB_LIMITS.zoom.max}
        unit=" %"
        onChange={(zoom) =>
          patchImage({ zoom }, "Увеличение своей картинки", "zoom")
        }
      />
      <Slider
        label={tr("Положение по горизонтали")}
        value={image.x}
        min={CLIMB_LIMITS.offset.min}
        max={CLIMB_LIMITS.offset.max}
        onChange={(x) => patchImage({ x }, "Положение своей картинки", "x")}
      />
      <Slider
        label={tr("Положение по вертикали")}
        value={image.y}
        min={CLIMB_LIMITS.offset.min}
        max={CLIMB_LIMITS.offset.max}
        onChange={(y) => patchImage({ y }, "Положение своей картинки", "y")}
      />
      <Slider
        label={tr("Подкраска в цвет метки")}
        value={image.tint}
        min={0}
        max={100}
        unit=" %"
        onChange={(tint) =>
          patchImage({ tint }, "Подкраска своей картинки", "tint")
        }
      />
      <V1Field wide>
        <SwitchLine
          label={tr("Убрать однотонный фон")}
          hint={tr("Белое или чёрное поле вокруг рисунка станет прозрачным.")}
          checked={image.keyOut}
          onChange={(keyOut) =>
            patchImage(
              { keyOut },
              keyOut ? tr("Фон картинки убран") : tr("Фон картинки оставлен"),
              "keyOut",
            )
          }
        />
      </V1Field>
      <V1Field label={tr("Поворот картинки")} wide>
        <SegmentedControl
          label={tr("Поворот картинки")}
          size="sm"
          options={ROTATIONS}
          value={String(image.rotate)}
          onChange={(value) =>
            patchImage(
              { rotate: Number(value) },
              "Поворот своей картинки",
              "rotate",
            )
          }
        />
      </V1Field>
      {slot.id === "arrow" ? (
        <p className="fx-hint">
          {tr(
            "Стрелка на картинке должна смотреть вверх: модель в игре уже стоит на стене остриём туда, куда лезть, как стрелка мода.",
          )}
        </p>
      ) : null}
    </>
  );
}

/* Тело строки метки: вид галереей, «Так же у…», цвет, надпись и тонкая настройка. */
function MarkBody({
  slot,
  design,
  thumbnails,
  asset,
  picture,
  onPatchMarker,
  onPickImage,
  onFont,
}) {
  useTr();
  const fileRef = useRef(null);
  const marker = design.markers[slot.id];
  const patch = (values, label, path) =>
    onPatchMarker(slot.id, values, label, path);
  if (!marker.enabled)
    return (
      <>
        <p className="fx-hint">{tr("Метка скрыта в игре")}</p>
        <ActionRows
          actions={[
            {
              id: "show",
              label: tr("Показать метку"),
              onClick: () =>
                patch(
                  { enabled: true },
                  `Метка «${slot.label}» показана`,
                  "enabled",
                ),
            },
          ]}
        />
      </>
    );
  const variant = climbVariant(slot.id, marker.variant);
  const colours = climbMarkerColours(design, slot.id);
  const own = Boolean(marker.colors);
  const twin = findClimbSlot(TWINS[slot.id]);
  /* Своя картинка — плиткой среди видов, только когда файл уже принесён: принести — плитка «+ своя картинка». */
  const items = CLIMB_VARIANTS[slot.id]
    .filter((item) => item.id !== "image" || marker.image)
    .map((item) => ({
      id: item.id,
      label: tr(item.label),
      title: tr(item.description),
      image: thumbnails?.[item.id] || "",
      icon:
        item.id === "image" ? (
          <ImageSquare aria-hidden="true" />
        ) : (
          <Swatches aria-hidden="true" />
        ),
    }));
  const select = (id) => {
    const next = climbVariant(slot.id, id);
    if (next)
      patch(
        { variant: id },
        `Метка «${slot.label}»: вид «${next.label}»`,
        "variant",
      );
  };
  const copyToTwin = () =>
    onPatchMarker(
      twin.id,
      {
        variant: marker.variant,
        image: marker.image,
        colors: marker.colors,
        scale: marker.scale,
        enabled: true,
      },
      `Метка «${twin.label}»: вид как у «${slot.label}»`,
      "variant",
    );
  const image = marker.variant === "image" ? marker.image : null;
  return (
    <>
      <V1Gallery
        label={tr("Вид")}
        own={{
          label: tr("своя картинка"),
          title: tr(
            "Принесите PNG или JPEG — впишите в метку или кадрируйте, цветом метки его можно подкрасить",
          ),
          onClick: () => fileRef.current?.click(),
        }}
        items={items}
        value={marker.variant}
        onChange={select}
      />
      <input
        ref={fileRef}
        className="climb-file-input"
        type="file"
        accept={IMAGE_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => onPickImage(slot.id, event)}
      />
      {slot.blank && marker.variant === "original" ? (
        <p className="fx-hint">{tr(BLANK_NOTE)}</p>
      ) : null}
      {picture?.state === "failed" ? (
        <p className="climb-note is-warning">
          {tr(
            "Картинку не удалось разобрать — метка рисуется так, как в моде.",
          )}
        </p>
      ) : null}
      {twin ? (
        <ActionRows
          actions={[
            {
              id: "twin",
              label: trFill("Так же у «{0}»", tr(twin.label)),
              onClick: copyToTwin,
            },
          ]}
        />
      ) : null}
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={trFill("Цвета метки «{0}»", tr(slot.label))}
          colours={CLIMB_FILL_SWATCHES}
          auto="Как у всех меток"
          value={own ? marker.colors.fill : null}
          onChange={(colour) =>
            colour
              ? patch(
                  { colors: { fill: colour, outline: colours.outline } },
                  own
                    ? `Цвет метки «${slot.label}»`
                    : `Свои цвета у «${slot.label}»`,
                  own ? "colors.fill" : "colors",
                )
              : patch(
                  { colors: null },
                  `«${slot.label}» в цветах набора`,
                  "colors",
                )
          }
        />
      </V1Field>
      {slot.text && variant?.text ? (
        <MarkText
          slot={slot}
          marker={marker}
          variant={variant}
          patch={patch}
          onFont={onFont}
        />
      ) : null}
      <V1Fine
        count={1 + (own ? 1 : 0) + (image ? 7 : 0)}
        columns={1}
        defaultOpen
      >
        <Slider
          label={trFill("Размер «{0}»", tr(slot.label))}
          value={marker.scale}
          min={CLIMB_LIMITS.scale.min}
          max={CLIMB_LIMITS.scale.max}
          unit=" %"
          onChange={(scale) =>
            patch({ scale }, `Размер метки «${slot.label}»`, "scale")
          }
        />
        {own ? (
          <V1Field label={tr("Обводка и надписи на табличке")}>
            <ColorSwatches
              label={tr("Обводка и надписи на табличке")}
              colours={OUTLINE_SWATCHES}
              value={marker.colors.outline}
              onChange={(outline) =>
                outline &&
                patch(
                  { colors: { ...marker.colors, outline } },
                  `Обводка метки «${slot.label}»`,
                  "colors.outline",
                )
              }
            />
          </V1Field>
        ) : null}
        {image ? (
          <PictureFine
            slot={slot}
            image={image}
            asset={asset}
            picture={picture}
            patch={patch}
          />
        ) : null}
      </V1Fine>
    </>
  );
}

/* Готовые залазы плитками: картинка — весь набор той же текстурой, что уедет в игру (как у прежних «Шаблонов»). */
function PresetGallery({ design, pictures, onPreset }) {
  useTr();
  const strips = useMemo(
    () =>
      Object.fromEntries(
        CLIMB_PRESETS.map((preset) => [
          preset.id,
          presetStrip(applyClimbPreset(design, preset), pictures),
        ]),
      ),
    [design, pictures],
  );
  return (
    <V1Gallery
      label={tr("Один вид на все метки")}
      size="lg"
      items={CLIMB_PRESETS.map((preset) => ({
        id: preset.id,
        label: tr(preset.label),
        title: tr(preset.description),
        image: strips[preset.id] || "",
        icon: <Swatches aria-hidden="true" />,
      }))}
      onChange={(id) => {
        const preset = CLIMB_PRESETS.find((item) => item.id === id);
        if (preset) onPreset(preset);
      }}
    />
  );
}

/* Градиент и обводка набора: общие на все метки без своего цвета. */
function LookBody({ style, onPatchStyle }) {
  useTr();
  return (
    <>
      <V1Field label={tr("Градиент")}>
        <SegmentedControl
          label={tr("Градиент меток")}
          size="sm"
          options={[
            { value: "solid", label: tr("Один цвет") },
            { value: "gradient", label: tr("Градиент") },
          ]}
          value={style.gradient ? "gradient" : "solid"}
          onChange={(value) =>
            onPatchStyle(
              { gradient: value === "gradient" },
              value === "gradient"
                ? tr("Градиент включён")
                : tr("Градиент выключен"),
              "gradient",
            )
          }
        />
      </V1Field>
      {style.gradient ? (
        <V1Field label={tr("Второй цвет")}>
          <ColorSwatches
            label={tr("Второй цвет")}
            colours={CLIMB_FILL_SWATCHES}
            value={style.fill2}
            onChange={(fill2) =>
              fill2 && onPatchStyle({ fill2 }, "Второй цвет градиента", "fill2")
            }
          />
        </V1Field>
      ) : null}
      <V1Field label={tr("Обводка и надписи на табличке")}>
        <ColorSwatches
          label={tr("Обводка и надписи на табличке")}
          colours={OUTLINE_SWATCHES}
          value={style.outline}
          onChange={(outline) =>
            outline &&
            onPatchStyle({ outline }, "Цвет обводки меток", "outline")
          }
        />
      </V1Field>
      <V1Fine count={3} defaultOpen>
        <Slider
          label={tr("Толщина обводки")}
          value={style.outlineWidth}
          min={0}
          max={100}
          unit=" %"
          onChange={(outlineWidth) =>
            onPatchStyle({ outlineWidth }, "Толщина обводки", "outlineWidth")
          }
        />
        <Slider
          label={tr("Ореол")}
          value={style.glow}
          min={0}
          max={100}
          unit=" %"
          onChange={(glow) => onPatchStyle({ glow }, "Ореол меток", "glow")}
        />
        <Slider
          label={tr("Непрозрачность")}
          value={style.opacity}
          min={CLIMB_LIMITS.opacity.min}
          max={CLIMB_LIMITS.opacity.max}
          unit=" %"
          onChange={(opacity) =>
            onPatchStyle({ opacity }, "Непрозрачность меток", "opacity")
          }
        />
      </V1Fine>
    </>
  );
}

/* Шрифт набора: образец — слова метки, как их пишет мод; свой шрифт — файлом или с ПК. */
function FontBody({ style, sample, onPatchStyle, onNotice }) {
  useTr();
  const fonts = [
    ...CLIMB_FONTS,
    ...(style.fontAsset
      ? [
          {
            id: "custom",
            label: style.fontName || tr("Свой шрифт"),
            family: ownFontStack(style.fontAsset, "Impact, sans-serif"),
          },
        ]
      : []),
  ];
  return (
    <>
      <V1Gallery
        label={tr("Шрифт надписей")}
        items={fonts.map((font) => ({
          id: font.id,
          label: font.label,
          title: font.label,
          image: (
            <span
              className="climb-font-sample"
              style={
                font.id === "custom"
                  ? { fontFamily: font.family }
                  : climbCssFont(font.id)
              }
              data-audit-ignore="caps"
            >
              {sample}
            </span>
          ),
        }))}
        value={style.font}
        onChange={(id) => {
          const font = fonts.find((item) => item.id === id);
          if (font)
            onPatchStyle({ font: id }, `Шрифт надписей: ${font.label}`, "font");
        }}
      />
      <FontSources
        onFont={(picked) =>
          onPatchStyle(
            { font: "custom", ...picked },
            `Шрифт надписей: ${picked.fontName}`,
            "font",
          )
        }
        onNotice={onNotice}
      />
    </>
  );
}

/* Размер всех меток, чёткость текстуры и яркость как в игре. */
function SizeBody({ design, onPatchStyle, onPatchTexture }) {
  useTr();
  return (
    <>
      <Slider
        label={tr("Размер всех меток")}
        value={design.style.scale}
        min={CLIMB_LIMITS.scale.min}
        max={CLIMB_LIMITS.scale.max}
        unit=" %"
        onChange={(scale) =>
          onPatchStyle({ scale }, "Размер всех меток", "scale")
        }
      />
      <V1Field label={tr("Чёткость текстуры")}>
        <SegmentedControl
          label={tr("Чёткость текстуры")}
          size="sm"
          options={CLIMB_TEXTURE_SIZES.map((size) => ({
            value: String(size),
            label: `${size}`,
          }))}
          value={String(design.texture.size)}
          onChange={(value) =>
            onPatchTexture({ size: Number(value) }, "Чёткость текстуры", "size")
          }
        />
      </V1Field>
      <ActionRows
        actions={[
          design.style.brightness !== STOCK_BRIGHTNESS && {
            id: "brightness-stock",
            label: tr("Вернуть яркость как в игре"),
            onClick: () =>
              onPatchStyle(
                { brightness: STOCK_BRIGHTNESS },
                "Свечение меток ночью",
                "brightness",
              ),
          },
        ]}
      />
    </>
  );
}

/**
 * `design` — макет залазов; `open`, `onOpen` — раскрытая строка (метка — та, что в кадре); `slotId` — метка в кадре;
 * `thumbnails` — плитки меток набора (`setThumbnails`), `variantThumbnails` — плитки видов метки в кадре; `settled`, `pictures` —
 * для картинок готовых залазов; `asset`, `picture` — своя картинка метки в кадре; `onDesign(next, label, path)` — правка макета целиком
 * (`commit` редактора); `onPreset`, `onReset` — готовый набор и «Как в игре».
 */
export default function ClimbLayersV1({
  design,
  open,
  onOpen,
  slotId,
  thumbnails = {},
  variantThumbnails = {},
  settled = design,
  pictures = {},
  asset = null,
  picture = null,
  onDesign,
  onPatchStyle,
  onPatchTexture,
  onPatchMarker,
  onPreset,
  onReset,
  onPickImage,
  onNotice = null,
}) {
  useTr();
  const style = design.style;
  const single = oneColour(design);
  const fillChanged = !same(style.fill, STOCK.style.fill);
  const marks = CLIMB_SLOTS.map((slot) => ({
    slot,
    marker: design.markers[slot.id],
    changed: markerChanged(slot, design.markers[slot.id]),
  }));
  const changed =
    marks.filter((item) => item.changed).length +
    (fillChanged ? 1 : 0) +
    (lookChanged(style) ? 1 : 0) +
    (fontChanged(style) ? 1 : 0) +
    (sizeChanged(design) ? 1 : 0);
  /* «Все метки одним цветом»: общий цвет, без градиента и без своих цветов у меток — одним шагом отмены. */
  const paintAll = (fill) =>
    onDesign(
      {
        ...design,
        style: { ...style, fill, gradient: false },
        markers: Object.fromEntries(
          Object.entries(design.markers).map(([id, marker]) => [
            id,
            { ...marker, colors: null },
          ]),
        ),
      },
      "Цвет меток",
      "style.fill",
    );
  const current = findClimbSlot(slotId);
  const sample =
    (current?.text && design.markers[current.id].label) ||
    STOCK.markers.stay.label;

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      className="climb-layers-v1"
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed > 0 ? onReset : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={[
          tr("Все метки одним цветом"),
          tr("Один вид на все метки"),
          tr("Размер всех меток"),
        ].join(" · ")}
        applied={single && fillChanged}
      >
        <V1Field label={tr("Все метки одним цветом")}>
          <ColorSwatches
            label={tr("Все метки одним цветом")}
            colours={CLIMB_FILL_SWATCHES}
            value={single ? style.fill : null}
            onChange={(colour) => colour && paintAll(colour)}
          />
        </V1Field>
        <PresetGallery
          design={settled}
          pictures={pictures}
          onPreset={onPreset}
        />
        <Slider
          label={tr("Размер всех меток")}
          value={style.scale}
          min={CLIMB_LIMITS.scale.min}
          max={CLIMB_LIMITS.scale.max}
          unit=" %"
          onChange={(scale) =>
            onPatchStyle({ scale }, "Размер всех меток", "scale")
          }
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Метки")}>
        {marks.map(({ slot, marker, changed: edited }) => (
          <V1Row
            key={slot.id}
            id={slot.id}
            title={tr(slot.label)}
            meta={placesText(slot.placements)}
            tooltip={`${tr(slot.label)} — ${tr(slot.description)}`}
            thumb={
              thumbnails[slot.id] ||
              (slot.text ? (
                <TextT aria-hidden="true" />
              ) : (
                <ArrowUp aria-hidden="true" />
              ))
            }
            swatch={
              marker.enabled ? climbMarkerColours(design, slot.id).fill : null
            }
            state={marker.enabled ? null : "hidden"}
            changed={edited}
            menu={{
              onColor: () => onOpen(slot.id),
              onReset: edited
                ? () =>
                    onPatchMarker(
                      slot.id,
                      { ...STOCK.markers[slot.id] },
                      `Метка «${slot.label}»: как в моде`,
                      "variant",
                    )
                : undefined,
              stock: true,
              hidden: !marker.enabled,
              onHide: () =>
                onPatchMarker(
                  slot.id,
                  { enabled: false },
                  `Метка «${slot.label}» ${tr("скрыта")}`,
                  "enabled",
                ),
              onShow: () =>
                onPatchMarker(
                  slot.id,
                  { enabled: true },
                  `Метка «${slot.label}» ${tr("показана")}`,
                  "enabled",
                ),
            }}
          >
            <MarkBody
              slot={slot}
              design={design}
              thumbnails={slot.id === slotId ? variantThumbnails : null}
              asset={slot.id === slotId ? asset : null}
              picture={slot.id === slotId ? picture : null}
              onPatchMarker={onPatchMarker}
              onPickImage={onPickImage}
              onFont={() => onOpen("font")}
            />
          </V1Row>
        ))}
      </V1Group>
      <V1Group title={tr("Все метки")}>
        <V1Row
          id="look"
          title={tr("Градиент и обводка")}
          meta={[tr("Градиент"), tr("Ореол"), tr("Непрозрачность")].join(" · ")}
          thumb={<Palette aria-hidden="true" />}
          swatch={style.gradient ? style.fill2 : null}
          changed={lookChanged(style)}
          menu={{
            onColor: () => onOpen("look"),
            onReset: lookChanged(style)
              ? () =>
                  onPatchStyle(
                    Object.fromEntries(
                      LOOK_KEYS.map((key) => [key, STOCK.style[key]]),
                    ),
                    "Цвета меток как в моде",
                    "look",
                  )
              : undefined,
          }}
        >
          <LookBody style={style} onPatchStyle={onPatchStyle} />
        </V1Row>
        <V1Row
          id="font"
          title={tr("Шрифт набора")}
          meta={
            style.font === "custom"
              ? style.fontName || tr("Свой шрифт")
              : CLIMB_FONTS.find((font) => font.id === style.font)?.label
          }
          thumb={<TextAa aria-hidden="true" />}
          changed={fontChanged(style)}
          menu={{
            onReset: fontChanged(style)
              ? () =>
                  onPatchStyle(
                    { font: STOCK.style.font },
                    `Шрифт надписей: ${CLIMB_FONTS[0].label}`,
                    "font",
                  )
              : undefined,
          }}
        >
          <FontBody
            style={style}
            sample={sample}
            onPatchStyle={onPatchStyle}
            onNotice={onNotice}
          />
        </V1Row>
        <V1Row
          id="size"
          title={tr("Размер и чёткость")}
          meta={`${style.scale} % · ${design.texture.size}`}
          thumb={<ArrowsOutSimple aria-hidden="true" />}
          changed={sizeChanged(design)}
          menu={{
            onReset: sizeChanged(design)
              ? () =>
                  onDesign(
                    {
                      ...design,
                      style: {
                        ...style,
                        scale: STOCK.style.scale,
                        brightness: STOCK_BRIGHTNESS,
                      },
                      texture: { ...design.texture, size: STOCK.texture.size },
                    },
                    "Размер и чёткость как в моде",
                    "size",
                  )
              : undefined,
          }}
        >
          <SizeBody
            design={design}
            onPatchStyle={onPatchStyle}
            onPatchTexture={onPatchTexture}
          />
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}
