/*
 * Флаги в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/flags/V1*.png`). Прежняя панель (`FlagsInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `FlagsStudio`.
 *
 * Слои: «Всё сразу» — один флаг на все флаги карты (страны плитками, «+ Своя картинка» первой, «Как в игре»), складки ткани,
 * «Сделать все флаги одинаковыми»; дальше 17 видов флагов игры строками. Открыть строку — этот флаг встаёт в кадр (та же цель,
 * что у стрелок над кадром), под строкой — галерея стран, студия, «Тонкая настройка» (складки, масштаб, сдвиги), подгонка и фон
 * полей. «⋯ → Вернуть как было» у вида — «как у всех флагов». Шаблоны стран — плитками внутри строки. Флаг в кадре один и
 * выбрать его щелчком нельзя — выделения нет (`selection="none"` у каркаса).
 */

import {
  FLAG_BRIGHTNESS,
  FLAG_CLOTH_ASPECT,
  FLAG_COUNTRIES,
  FLAG_FITS,
  FLAG_FIT_LABELS,
  FLAG_FOLDS,
  FLAG_KINDS,
  FLAG_OFFSET,
  FLAG_SATURATION,
  FLAG_TOTAL,
  FLAG_ZOOM,
  flagCountry,
  flagIsOwn,
  flagLookDraws,
  flagLookIsStock,
  flagLookOf,
} from "@modovik/climb-contract/recolor/flags";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import { Flag } from "../../../components/ui/icons.jsx";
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
import {
  AssetPicture,
  useFilePick,
} from "../building-editor/building-v1-bits.jsx";
import {
  HANGAR_EMBLEM_ACCEPT,
  convertedImageText,
  saveHangarEmblem,
} from "../hangar-editor/hangar-emblem.js";
import StudioPictureButton from "../texture-studio/StudioPictureButton.jsx";
import { countryThumb } from "./flags-art.js";
import { flagStudioSurface } from "./flags-studio.js";
import {
  ALL_FLAGS,
  FLAG_SWATCHES,
  flagsText,
  kindStateText,
  lookText,
  offsetText,
  percentText,
  targetLabel,
} from "./flags-text.js";
import { trFill } from "../../../locales/tr-fill.js";
import { tr, useTr } from "../../../locales/ui.js";

const IMAGE_HINT =
  "Любая картинка. Лучше вытянутая, как флаг. Остаётся на этом компьютере.";
const STOCK = "standard";
const IMAGE = "image";

/* Плитка галереи — что выбрано у цели: страна, своя картинка или «как в игре». */
const lookValue = (look) =>
  look.mode === "country"
    ? look.country
    : look.mode === "image"
      ? IMAGE
      : STOCK;

/* По длине полотнища картинка вылезает за кадр? — тот же расчёт, что у прежней подгонки. */
function alongOf(look) {
  const { width, height } = look.image;
  const ratio = width && height ? width / height : FLAG_CLOTH_ASPECT;
  const gap = ratio - FLAG_CLOTH_ASPECT;
  return look.fit === "cover" ? gap > 0 : gap < 0;
}

/** Картинка строки: флаг выбранной страны, своя картинка или значок флага. */
function LookThumb({ look }) {
  if (look.mode === "image" && look.image.asset)
    return <AssetPicture asset={look.image.asset} />;
  const url = look.mode === "country" ? countryThumb(look.country, 68, 36) : "";
  return url ? (
    <img src={url} alt="" draggable={false} />
  ) : (
    <Flag aria-hidden="true" />
  );
}

/** Тело строки флага (и «Всего сразу»): страны и своя картинка, студия, складки, подгонка, яркость. */
function FlagBody({
  target,
  look,
  own,
  galleryLabel,
  onLook,
  onCountry,
  onStock,
  onDropImage,
  onNotice,
  children = null,
}) {
  useTr();
  const name = targetLabel(target);
  const set = (patch, step) => onLook(patch, `${name}: ${step}`);
  const adopt = (image) => set({ mode: "image", image }, tr("своя картинка"));
  const file = useFilePick(
    HANGAR_EMBLEM_ACCEPT,
    async (picked) => {
      try {
        const { converted, ...saved } = await saveHangarEmblem(picked);
        adopt(saved);
        if (converted) onNotice?.(convertedImageText(converted), "info");
      } catch (error) {
        onNotice?.(String(error?.message || error), "error");
      }
    },
    `${name}: ${tr("своя картинка")}`,
  );
  const picture = look.mode === "image" && Boolean(look.image.asset);
  const fitted = picture && look.fit !== "stretch";
  const zoomed = look.zoom > FLAG_ZOOM.standard;
  const along = picture && alongOf(look);
  /* Своя картинка места — плиткой «своей» с корзинкой (правило владельца: на своём — корзинка, без подтверждения). Помнится и
     после выбора страны: вернуться к ней — щелчком, убрать — корзинкой. */
  const mine = look.image.asset
    ? {
        id: IMAGE,
        label: look.image.name || tr("Своя картинка"),
        image: <AssetPicture asset={look.image.asset} />,
      }
    : null;
  const items = [
    { id: STOCK, label: tr("Как в игре"), icon: <Flag aria-hidden="true" /> },
    ...FLAG_COUNTRIES.map((country) => {
      const url = countryThumb(country.id);
      return {
        id: country.id,
        label: tr(country.label),
        image: url || undefined,
        icon: url ? undefined : <Flag aria-hidden="true" />,
      };
    }),
  ];
  const offsets = [
    [
      "offsetX",
      "Сдвиг по длине",
      ["к древку", "к краю"],
      "сдвиг по длине",
      true,
    ],
    ["offsetY", "Сдвиг по высоте", ["вверх", "вниз"], "сдвиг по высоте", false],
  ].filter(
    ([, , , , lengthwise]) => fitted && (along === lengthwise || zoomed),
  );
  const draws = look.mode !== "standard";
  const fine = [draws, fitted, ...offsets].filter(Boolean).length;
  const back = [
    own &&
      look.brightness !== FLAG_BRIGHTNESS.standard && {
        id: "brightness",
        label: tr("Вернуть яркость как в игре"),
        onClick: () =>
          set(
            { brightness: FLAG_BRIGHTNESS.standard },
            tr("яркость как в игре"),
          ),
      },
    own &&
      look.saturation !== FLAG_SATURATION.standard && {
        id: "saturation",
        label: tr("Вернуть цвет как в игре"),
        onClick: () =>
          set({ saturation: FLAG_SATURATION.standard }, tr("цвет как в игре")),
      },
  ];
  return (
    <>
      {file.node}
      <V1Gallery
        label={galleryLabel}
        own={{
          label: tr("Своя картинка"),
          title: tr(IMAGE_HINT),
          onClick: file.open,
          disabled: file.busy,
        }}
        items={items}
        stockId={STOCK}
        mine={mine}
        onRemove={mine && onDropImage ? () => onDropImage() : undefined}
        value={own ? lookValue(look) : null}
        onChange={(id) => {
          if (id === STOCK) onStock();
          else if (id === IMAGE) set({ mode: "image" }, tr("своя картинка"));
          else {
            const country = flagCountry(id);
            if (country) onCountry(country);
          }
        }}
      />
      <V1Field label={tr("Студия")}>
        <StudioPictureButton
          caption={tr("Кисть, слои, текст")}
          label={tr("Нарисовать в студии")}
          slug={`flag-${target}`}
          getSurface={() => flagStudioSurface(target)}
          image={picture ? look.image : null}
          onImage={adopt}
          onNotice={onNotice}
        />
      </V1Field>
      {fine ? (
        <V1Fine count={fine} columns={2} defaultOpen>
          {draws ? (
            <Slider
              label={tr("Складки ткани")}
              value={look.folds}
              min={FLAG_FOLDS.min}
              max={FLAG_FOLDS.max}
              format={percentText}
              onChange={(folds) => set({ folds }, tr("складки ткани"))}
            />
          ) : null}
          {fitted ? (
            <Slider
              label={tr("Масштаб")}
              value={look.zoom}
              min={FLAG_ZOOM.min}
              max={FLAG_ZOOM.max}
              step={5}
              format={percentText}
              onChange={(zoom) => set({ zoom }, tr("масштаб"))}
            />
          ) : null}
          {offsets.map(([field, label, ends, step]) => (
            <Slider
              key={field}
              label={tr(label)}
              value={look[field]}
              min={FLAG_OFFSET.min}
              max={FLAG_OFFSET.max}
              format={(value) =>
                offsetText(
                  value,
                  ends.map((word) => tr(word)),
                )
              }
              onChange={(value) => set({ [field]: value }, tr(step))}
            />
          ))}
        </V1Fine>
      ) : null}
      {picture ? (
        <V1Field label={tr("Подгонка")}>
          <SegmentedControl
            label={tr("Подгонка")}
            options={FLAG_FITS.map((fit) => ({
              value: fit,
              label: tr(FLAG_FIT_LABELS[fit]),
            }))}
            value={look.fit}
            onChange={(fit) => set({ fit }, tr("подгонка"))}
          />
        </V1Field>
      ) : null}
      {picture && look.fit === "contain" ? (
        <V1Field label={tr("Фон полей")}>
          <ColorSwatches
            label={tr("Фон полей")}
            colours={FLAG_SWATCHES}
            value={look.background}
            onChange={(background) =>
              background && set({ background }, tr("фон полей"))
            }
          />
        </V1Field>
      ) : null}
      <ActionRows actions={back} />
      {children}
    </>
  );
}

/**
 * Панель слоёв флагов V1.
 * - `project` — работа; `target` — флаг в кадре (`ALL_FLAGS` или вид); открыть строку = поставить её флаг в кадр (`onOpen`).
 * - `onLook`, `onCountry`, `onStock` — правки флага в кадре, как у прежней панели; `onDropImage()` — корзинка своей картинки
 *   флага в кадре (`flags-own-picture.js`); `onOwn(id, false)` — вид «как у всех»;
 *   `onClearOwn` — все виды как у всех; `onReset` — «Вернуть всё».
 */
export default function FlagsLayersV1({
  project,
  target,
  open,
  onOpen,
  onLook,
  onCountry,
  onStock,
  onDropImage,
  onOwn,
  onClearOwn,
  onReset,
  onNotice,
}) {
  useTr();
  const ownCount = Object.keys(project.kinds).length;
  const allChanged = !flagLookIsStock(project.all);
  const changed = ownCount + (allChanged ? 1 : 0);
  const body = (id, look, own, galleryLabel, extra = null) =>
    target === id ? (
      <FlagBody
        project={project}
        target={id}
        look={look}
        own={own}
        galleryLabel={galleryLabel}
        onLook={onLook}
        onCountry={onCountry}
        onStock={onStock}
        onDropImage={onDropImage}
        onNotice={onNotice}
      >
        {extra}
      </FlagBody>
    ) : (
      true
    );
  const clearOwn =
    ownCount > 0 ? (
      <ActionRows
        actions={[
          {
            id: "clear-own",
            label: tr("Сделать все флаги одинаковыми"),
            title: trFill(
              "Виды со своим флагом ({0}) станут как все",
              ownCount,
            ),
            onClick: onClearOwn,
          },
        ]}
      />
    ) : null;

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed ? onReset : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Один флаг на все · Складки ткани · Свои правки флагов")}
        applied={allChanged}
      >
        {body(ALL_FLAGS, project.all, true, tr("Один флаг на все"), clearOwn)}
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Флаги игры")} note={flagsText(FLAG_TOTAL)}>
        {FLAG_KINDS.map((kind) => {
          const look = flagLookOf(project, kind.id);
          const own = flagIsOwn(project, kind.id);
          const meta = [
            flagsText(kind.count),
            own ? kindStateText(project, kind.id) : null,
            kind.id === target ? tr("в кадре") : null,
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <V1Row
              key={kind.id}
              id={kind.id}
              title={tr(kind.label)}
              meta={meta}
              thumb={<LookThumb look={look} />}
              changed={own}
              tooltip={`${tr(kind.label)} — ${flagsText(kind.count)} · ${flagLookDraws(look) ? lookText(look) : tr("как в игре")}`}
              menu={{ onReset: own ? () => onOwn(kind.id, false) : undefined }}
            >
              {body(kind.id, look, own, tr("Флаг страны"))}
            </V1Row>
          );
        })}
      </V1Group>
    </V1Layers>
  );
}
