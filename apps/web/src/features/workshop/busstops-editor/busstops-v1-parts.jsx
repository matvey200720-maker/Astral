/*
 * Части остановок и будок в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/busstops/V1*.png`). Прежние поля (`FinishField`, части `BoothsInspector`) не тронуты.
 *
 * В раскрытой строке: галерея «Отделка» (первой — «+ Своя картинка», дальше «Как в игре», свой цвет, без текстуры, узор, градиент),
 * цвет кружками и «Тонкая настройка» — органы выбранной отделки (те же, что у отделки здания V1), светотень листа и студия.
 * Картинок-образцов нет: плитки — значком. Все правки — прежним `onChange(patch, шаг)` части; своя картинка — плиткой с
 * корзинкой (`onDropImage(patch, шаг)` хозяина, без него — тем же `onChange`).
 */

import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import {
  BOOTH_GLASS_STRENGTH,
  BOOTH_PICTURE_DEFAULTS,
  findBoothPart,
} from "@modovik/climb-contract/recolor/busstop-booths";
import {
  SLOT_LIMITS,
  normalizeSlotTransform,
} from "@modovik/climb-contract/recolor/arena-slots";
import { FINISH_LIMITS } from "@modovik/climb-contract/recolor/finish";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  CircleHalf,
  GameController,
  Palette,
  Shapes,
  Square,
} from "../../../components/ui/icons.jsx";
import { V1Field, V1Fine, V1Gallery } from "../../../components/ui/v1/index.js";
import {
  GradientFine,
  ImageFine,
  PatternFine,
} from "../building-editor/building-v1-finish.jsx";
import {
  AssetPicture,
  useFilePick,
} from "../building-editor/building-v1-bits.jsx";
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import { StudioButton } from "../finish/FinishField.jsx";
import {
  FINISH_IMAGE_ACCEPT,
  saveFinishImage,
} from "../finish/finish-assets.js";
import { saveGifSurfacePicture } from "../models/model-assets.js";
import {
  BOOTH_SWATCHES,
  boothPartLabel,
  boothSurfaceModeOptions,
} from "./booths-text.js";
import { percentText } from "./busstops-text.js";
import { dropPicturePatch } from "./busstops-own-picture.js";
import { tr, useTr } from "../../../locales/ui.js";

const SHEET_EFFECTS = Object.freeze([
  "solid",
  "gradient",
  "rainbow",
  "shimmer",
]);
const FINISHES = Object.freeze(["pattern", "image", "gradient"]);
const GIF_ACCEPT = `${FINISH_IMAGE_ACCEPT},image/gif,image/apng,.gif,.apng`;
const MODE_ICONS = Object.freeze({
  standard: GameController,
  colour: Palette,
  flat: Square,
  pattern: Shapes,
  gradient: CircleHalf,
});
const FIT_OPTIONS = Object.freeze([
  ["cover", "Заполнить"],
  ["contain", "Вписать"],
  ["stretch", "Растянуть"],
]);
const BACKGROUND_OPTIONS = Object.freeze([
  ["keep", "Как было"],
  ["colour", "Цвет"],
]);
const scaleText = (value) => `${Math.round(value * 100)} %`;
const SHEET_DIRECTIONS = () => ({
  along: tr("Вдоль листа"),
  across: tr("Поперёк листа"),
  height: tr("Снизу вверх"),
});

/** Подпись строки части: что на ней стоит («Как в игре», «Свой цвет», «Узор»…). */
export function surfaceText(settings, modes) {
  if (!settings || settings.mode === "standard") return tr("Как в игре");
  if (settings.mode === "image")
    return settings.image?.name || tr("Своя картинка");
  const label = modes.find(([value]) => value === settings.mode)?.[1];
  return label ? tr(label) : "";
}

/* Цвет части: ровным цветом (у «Без текстуры» — тем же режимом), у прочих — `look` или `colour`. */
const colourOf = (settings) =>
  settings.look ? normalizeColourEffect(settings.look).colour : settings.colour;

/* Своя картинка части — плиткой «своей» с корзинкой (правило владельца: на своём — корзинка, без подтверждения). */
function minePicture(settings) {
  if (!settings.image?.asset) return null;
  return {
    id: "image",
    label: (
      <span data-audit-ignore="caps">
        {settings.image.name || tr("Своя картинка")}
      </span>
    ),
    title: settings.image.name || tr("Своя картинка"),
    image: <AssetPicture asset={settings.image.asset} />,
  };
}

/* Корзинка своей картинки: одной правкой (`busstops-own-picture.js`); `onDropImage` хозяина — если ему надо ещё и снять
   «свой облик» вида, иначе — обычной правкой части. */
function trashOf(settings, title, onChange, onDropImage) {
  if (!settings.image?.asset) return undefined;
  return () => {
    const label = `${title}: ${tr("своя картинка удалена")}`;
    (onDropImage || onChange)(dropPicturePatch(settings), label);
  };
}

/* Плитки режимов: «Как в игре» первой; своя картинка — не здесь, а «своей» плиткой (`minePicture`). */
function modeItems(settings, modes) {
  return [
    ...modes
      .filter(([value]) => value !== "image")
      .map(([value, label]) => {
        const Icon = MODE_ICONS[value] || Palette;
        return {
          id: value,
          label: value === "standard" ? tr("Как в игре") : tr(label),
          icon: <Icon aria-hidden="true" />,
        };
      }),
  ];
}

/* Своя картинка из файла: у рекламы остановок — и гифка (плашка перед постером её играет). */
function usePartPicture(settings, onChange, onNotice, gif) {
  return useFilePick(
    gif ? GIF_ACCEPT : FINISH_IMAGE_ACCEPT,
    async (file) => {
      try {
        const { notice, ...saved } = gif
          ? await saveGifSurfacePicture(file, "busstops", {
              save: saveFinishImage,
            })
          : await saveFinishImage(file);
        const { animation: _previous, ...rest } = settings.image || {};
        onChange(
          {
            mode: "image",
            image: {
              ...rest,
              ...saved,
              ...(saved.animation ? { fit: "stretch" } : {}),
            },
          },
          "Своя картинка",
        );
        if (notice) onNotice?.(notice);
      } catch (error) {
        onNotice?.(String(error?.message || error), "error");
      }
    },
    tr("Своя картинка"),
  );
}

/**
 * Отделка части остановки или крыши и пола будки.
 * - `title` — имя части; `label` — подпись галереи (по умолчанию «Отделка»); `settings` — её поверхность (`mode`, `look`, `pattern`, `gradient`, `image`, `shade`); `modes` — `[режим, подпись]`.
 * - `swatches` — быстрые цвета; `studio` — лист для «Студии» (как у прежнего поля) или `null`; `gif` — своя картинка может быть гифкой.
 * - `gifNote` — пояснение под гифкой (сколько играет).
 * - `onDropImage(patch, шаг)` — корзинка своей картинки (`busstops-own-picture.js`); без него — `onChange`.
 */
export function SurfaceV1({
  title,
  label = null,
  settings,
  modes,
  swatches,
  studio = null,
  gif = false,
  gifNote = "",
  onChange,
  onDropImage = null,
  onNotice,
}) {
  useTr();
  const picker = usePartPicture(settings, onChange, onNotice, gif);
  const hasImage = modes.some(([value]) => value === "image");
  const paintable = modes.some(
    ([value]) => value === "colour" || value === "flat",
  );
  const look = normalizeColourEffect(settings.look);
  const painted = settings.mode === "colour" || settings.mode === "flat";
  const tile =
    settings.mode === "image"
      ? settings.image?.asset
        ? "image"
        : null
      : settings.mode;
  const paint = (colour) =>
    colour &&
    onChange(
      {
        mode: settings.mode === "flat" ? "flat" : "colour",
        look: normalizeColourEffect({
          ...look,
          mode:
            settings.mode === "colour" && look.mode !== "solid"
              ? look.mode
              : "solid",
          colour,
        }),
      },
      `${title}: ${tr("цвет")}`,
    );
  return (
    <>
      {hasImage ? picker.node : null}
      <V1Gallery
        label={label ?? tr("Отделка")}
        fit="cover"
        own={
          hasImage
            ? {
                label: gif
                  ? tr("Своя картинка или гифка")
                  : tr("Своя картинка"),
                onClick: picker.open,
                disabled: picker.busy,
              }
            : null
        }
        items={modeItems(settings, modes)}
        stockId="standard"
        mine={hasImage ? minePicture(settings) : null}
        onRemove={
          hasImage ? trashOf(settings, title, onChange, onDropImage) : undefined
        }
        value={tile}
        onChange={(mode) => onChange({ mode }, `${title}: ${tr("отделка")}`)}
      />
      {paintable ? (
        <V1Field label={tr("Цвет")}>
          <ColorSwatches
            label={`${title} · ${tr("Цвет")}`}
            colours={swatches}
            value={painted ? look.colour : null}
            onChange={paint}
          />
        </V1Field>
      ) : null}
      <V1Fine columns={1}>
        {painted ? (
          <V1Field wide>
            <ColourEffectField
              label={tr("Цвет")}
              subject={title}
              value={settings.look}
              swatches={swatches}
              modes={settings.mode === "flat" ? ["solid"] : SHEET_EFFECTS}
              directionLabels={SHEET_DIRECTIONS()}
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
        {settings.mode === "image" && settings.image?.animation && gifNote ? (
          <p className="fx-hint" role="note" data-busstops-gif>
            {gifNote}
          </p>
        ) : null}
        {FINISHES.includes(settings.mode) ? (
          <Slider
            label={tr("Светотень листа")}
            value={settings.shade}
            min={FINISH_LIMITS.shade[0]}
            max={FINISH_LIMITS.shade[1]}
            format={percentText}
            onChange={(shade) =>
              onChange({ shade }, `${title}: ${tr("детали основы")}`)
            }
          />
        ) : null}
        {studio && !gif && hasImage ? (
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
        ) : null}
      </V1Fine>
    </>
  );
}

/* Корпус, козырёк, рамы и стекло будки: «Как в игре» или свой цвет (у стекла — оттенок и его сила). */
function ColourPartV1({ id, settings, onChange }) {
  useTr();
  const title = boothPartLabel(id);
  const glass = id === "glass";
  return (
    <>
      <V1Field label={glass ? tr("Оттенок") : tr("Цвет")}>
        <ColorSwatches
          label={`${title} · ${glass ? tr("Оттенок") : tr("Цвет")}`}
          colours={BOOTH_SWATCHES}
          value={settings.mode === "colour" ? settings.colour : null}
          onChange={(colour) =>
            colour &&
            onChange(
              { mode: "colour", colour },
              `${title}: ${glass ? tr("оттенок") : tr("цвет")}`,
            )
          }
        />
      </V1Field>
      {glass && settings.mode === "colour" ? (
        <V1Fine columns={1} defaultOpen>
          <Slider
            label={tr("Сила оттенка")}
            value={settings.strength}
            min={BOOTH_GLASS_STRENGTH.min}
            max={BOOTH_GLASS_STRENGTH.max}
            step={5}
            format={percentText}
            onChange={(strength) =>
              onChange({ strength }, `${title}: ${tr("сила оттенка")}`)
            }
          />
        </V1Fine>
      ) : null}
    </>
  );
}

/* Надписи и листки будки: свой цвет, без текстуры или своя картинка с подгонкой. */
function PicturePartV1({ id, settings, onChange, onDropImage, onNotice }) {
  useTr();
  const title = boothPartLabel(id);
  const modes = boothSurfaceModeOptions(id);
  const picker = useFilePick(
    FINISH_IMAGE_ACCEPT,
    async (file) => {
      try {
        const saved = await saveFinishImage(file);
        onChange(
          { mode: "image", image: { ...settings.image, ...saved } },
          `${title}: ${tr("своя картинка")}`,
        );
      } catch (error) {
        onNotice?.(String(error?.message || error), "error");
      }
    },
    `${title}: ${tr("своя картинка")}`,
  );
  const transform = settings.transform;
  const set = (values, label) =>
    onChange(
      {
        transform: normalizeSlotTransform(
          { ...transform, ...values },
          BOOTH_PICTURE_DEFAULTS,
        ),
      },
      label,
    );
  const painted = settings.mode === "colour" || settings.mode === "flat";
  const picture = settings.mode === "image" && settings.image?.asset;
  return (
    <>
      {picker.node}
      <V1Gallery
        label={tr("Отделка")}
        fit="cover"
        own={{
          label: tr("Своя картинка"),
          onClick: picker.open,
          disabled: picker.busy,
        }}
        items={modeItems(settings, modes)}
        stockId="standard"
        mine={minePicture(settings)}
        onRemove={trashOf(settings, title, onChange, onDropImage)}
        value={
          settings.mode === "image"
            ? settings.image?.asset
              ? "image"
              : null
            : settings.mode
        }
        onChange={(mode) => onChange({ mode }, `${title}: ${tr("облик")}`)}
      />
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={`${title} · ${tr("Цвет")}`}
          colours={BOOTH_SWATCHES}
          value={painted ? settings.colour : null}
          onChange={(colour) =>
            colour &&
            onChange(
              { mode: settings.mode === "flat" ? "flat" : "colour", colour },
              `${title}: ${tr("цвет")}`,
            )
          }
        />
      </V1Field>
      {picture ? (
        <V1Fine columns={1} defaultOpen>
          <SegmentedControl
            label={tr("Подгонка")}
            size="sm"
            options={FIT_OPTIONS.map(([value, label]) => ({
              value,
              label: tr(label),
            }))}
            value={transform.fit}
            onChange={(fit) => set({ fit }, `${title}: ${tr("как вписать")}`)}
          />
          <Slider
            label={tr("Размер картинки")}
            value={transform.scale}
            min={SLOT_LIMITS.scale[0]}
            max={SLOT_LIMITS.scale[1]}
            step={0.05}
            format={scaleText}
            onChange={(scale) =>
              set({ scale }, `${title}: ${tr("размер картинки")}`)
            }
          />
          <SegmentedControl
            label={tr("Фон вокруг картинки")}
            size="sm"
            options={BACKGROUND_OPTIONS.map(([value, label]) => ({
              value,
              label: tr(label),
            }))}
            value={
              transform.background === "clear" ? "keep" : transform.background
            }
            onChange={(background) =>
              set({ background }, `${title}: ${tr("фон")}`)
            }
          />
          {transform.background === "colour" ? (
            <V1Field label={tr("Цвет фона")}>
              <ColorSwatches
                label={`${title} · ${tr("Цвет фона")}`}
                colours={BOOTH_SWATCHES}
                value={transform.backgroundColour}
                onChange={(backgroundColour) =>
                  backgroundColour &&
                  set({ backgroundColour }, `${title}: ${tr("цвет фона")}`)
                }
              />
            </V1Field>
          ) : null}
        </V1Fine>
      ) : null}
    </>
  );
}

/** Часть будки в раскрытой строке — по её роду: цвет, отделка, картинка или стекло. */
export function BoothPartV1({
  id,
  settings,
  onChange,
  onDropImage = null,
  onNotice,
}) {
  const kind = findBoothPart(id)?.kind;
  if (kind === "finish")
    return (
      <SurfaceV1
        title={boothPartLabel(id)}
        settings={settings}
        modes={boothSurfaceModeOptions(id)}
        swatches={BOOTH_SWATCHES}
        onChange={onChange}
        onDropImage={onDropImage}
        onNotice={onNotice}
      />
    );
  if (kind === "picture")
    return (
      <PicturePartV1
        id={id}
        settings={settings}
        onChange={onChange}
        onDropImage={onDropImage}
        onNotice={onNotice}
      />
    );
  return <ColourPartV1 id={id} settings={settings} onChange={onChange} />;
}

/** Цвет кружка строки части: свой цвет — его, прочее — нет. */
export const partSwatch = (settings) =>
  settings && (settings.mode === "colour" || settings.mode === "flat")
    ? colourOf(settings) || null
    : null;
