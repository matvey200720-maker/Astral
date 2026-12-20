/*
 * Стороны здания и щиты на крыше в виде V1 (слово владельца 10.12.2026, только альфа; эталон — `V1*.png` Мегамолла и Ашана).
 * Прежние органы (`SideTool`, `BillboardTool` в `BuildingInspector`) не тронуты: здесь те же правки той же работы.
 *
 * Сторона: галерея «Баннер» («+ Свой баннер», «Как в игре», свой баннер картинкой), цвет кружками и «Тонкая настройка» — подгонка,
 * эффект цвета, рельеф стены, надпись и таблички поверх, непрозрачность, студия. Щит: галерея «Фото» и то же для фото. «Один баннер
 * на все четыре стороны» — у «Всё сразу» (`BannerAllV1`).
 */

import {
  buildingSidePanels,
  buildingSidePixels,
} from "@modovik/climb-contract/recolor/buildings";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import Button from "../../../components/ui/Button.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import SurfaceFit from "../../../components/ui/SurfaceFit.jsx";
import { GameController } from "../../../components/ui/icons.jsx";
import { V1Field, V1Fine, V1Gallery } from "../../../components/ui/v1/index.js";
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import {
  HANGAR_EMBLEM_ACCEPT,
  convertedImageText,
  saveHangarEmblem,
  saveWallImage,
} from "../hangar-editor/hangar-emblem.js";
import StudioPictureButton from "../texture-studio/StudioPictureButton.jsx";
import {
  buildingBoardSurface,
  buildingSideSurface,
} from "./building-studio.js";
import { BUILDING_SWATCHES, percentText, pixelsText } from "./building-text.js";
import { AssetPicture, useFilePick } from "./building-v1-bits.jsx";
import { trFill } from "../../../locales/tr-fill.js";
import { tr, useTr } from "../../../locales/ui.js";

const NO_IMAGE = Object.freeze({ asset: "", name: "", width: 0, height: 0 });
const SIDE_EFFECTS = Object.freeze([
  "solid",
  "gradient",
  "rainbow",
  "shimmer",
  "line",
]);

/** Сторона отличается от игры: свой цвет или баннер с картинкой (как `sideIsStock` работы). */
export const sideChanged = (item) =>
  item?.mode === "colour" ||
  (item?.mode === "banner" && Boolean(item.image?.asset));

/** Что стоит на стороне — подписью строки. */
export function sideText(item) {
  if (item?.mode === "colour") return tr("Свой цвет");
  if (item?.mode === "banner" && item.image?.asset)
    return item.image?.name || tr("Свой баннер");
  return tr("Как в игре");
}

/* Своя картинка из файла: сохранить и положить в работу; пересчёт формата — сообщением, ошибка — им же. */
function useImagePick(save, onImage, onNotice, label) {
  return useFilePick(
    HANGAR_EMBLEM_ACCEPT,
    async (file) => {
      try {
        const { converted, ...saved } = await save(file);
        onImage(saved);
        if (converted) onNotice?.(convertedImageText(converted), "info");
      } catch (error) {
        onNotice?.(String(error?.message || error), "error");
      }
    },
    label,
  );
}

/* Вкл./выкл. двумя кнопками — выключателей в виде V1 нет (слово владельца 10.12.2026). */
const ON_OFF = () => [
  { value: "on", label: tr("Вкл.") },
  { value: "off", label: tr("Выкл.") },
];

/** Одна сторона здания в раскрытой строке. `side` — сторона описи; `onSide(ids, patch, шаг)` — прежняя правка сторон. */
export function SideV1({ place, side, project, onSide, onNotice }) {
  useTr();
  const item = project.sides[side.id];
  const pixels = buildingSidePixels(place, side.id);
  const wide = Boolean(buildingSidePanels(place, side.id));
  const save = wide ? saveWallImage : saveHangarEmblem;
  const look = normalizeColourEffect(item.look);
  const set = (patch, step) => onSide(side.id, patch, `${side.label}: ${step}`);
  const banner = item.mode === "banner";
  const image = banner ? item.image : NO_IMAGE;
  const picker = useImagePick(
    save,
    (saved) => set({ mode: "banner", image: saved }, "баннер"),
    onNotice,
    tr("Свой баннер"),
  );
  return (
    <>
      {picker.node}
      <V1Gallery
        label={tr("Баннер")}
        note={pixelsText(pixels)}
        own={{
          label: tr("Свой баннер"),
          onClick: picker.open,
          disabled: picker.busy,
        }}
        items={[
          {
            id: "standard",
            label: tr("Как в игре"),
            icon: <GameController aria-hidden="true" />,
          },
          ...(item.image?.asset
            ? [
                {
                  id: "banner",
                  label: item.image?.name || tr("Свой баннер"),
                  image: <AssetPicture asset={item.image?.asset} />,
                },
              ]
            : []),
        ]}
        value={
          item.mode === "standard"
            ? "standard"
            : banner && item.image?.asset
              ? "banner"
              : null
        }
        onChange={(id) =>
          id === "standard"
            ? set({ mode: "standard" }, "как в игре")
            : set({ mode: "banner" }, "баннер")
        }
      />
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={`${tr(side.label)} · ${tr("Цвет")}`}
          colours={BUILDING_SWATCHES}
          value={item.mode === "colour" ? look.colour : null}
          onChange={(colour) =>
            colour &&
            set(
              {
                mode: "colour",
                look: normalizeColourEffect({ ...look, colour }),
              },
              "цвет",
            )
          }
        />
      </V1Field>
      <V1Fine columns={1} defaultOpen>
        {banner && image.asset ? (
          <SurfaceFit
            fit={item.fit}
            onFit={(fit) => set({ fit }, "подгонка")}
            background={
              item.fit === "contain"
                ? {
                    value: item.background,
                    swatches: BUILDING_SWATCHES,
                    onChange: (background) => set({ background }, "фон"),
                  }
                : null
            }
          />
        ) : null}
        {item.mode === "colour" ? (
          <>
            <V1Field wide>
              <ColourEffectField
                label={tr("Цвет")}
                subject={tr("Цвет стороны")}
                value={item.look}
                swatches={BUILDING_SWATCHES}
                modes={SIDE_EFFECTS}
                directionLabels={{
                  along: tr("Вдоль стены"),
                  across: tr("Снизу вверх"),
                  height: tr("Снизу вверх"),
                }}
                onChange={(next) => set({ look: next }, "цвет")}
              />
            </V1Field>
            <V1Field label={tr("Рельеф стены")}>
              <SegmentedControl
                label={tr("Рельеф стены")}
                size="sm"
                options={ON_OFF()}
                value={item.relief ? "on" : "off"}
                onChange={(value) => set({ relief: value === "on" }, "рельеф")}
              />
            </V1Field>
          </>
        ) : null}
        {item.mode !== "standard" ? (
          <>
            <V1Field label={tr("Надпись и таблички поверх")}>
              <SegmentedControl
                label={tr("Надпись и таблички поверх")}
                size="sm"
                options={ON_OFF()}
                value={item.signs ? "on" : "off"}
                onChange={(value) =>
                  set(
                    { signs: value === "on", signsSet: true },
                    "надпись поверх",
                  )
                }
              />
            </V1Field>
            <Slider
              label={tr("Непрозрачность")}
              value={item.opacity}
              min={10}
              max={100}
              format={percentText}
              onChange={(opacity) => set({ opacity }, "непрозрачность")}
            />
          </>
        ) : null}
        <V1Field label={tr("Студия")} wide>
          <StudioPictureButton
            getSurface={() => buildingSideSurface(place, side.id, { project })}
            image={image}
            onImage={(next) => set({ mode: "banner", image: next }, "баннер")}
            onNotice={onNotice}
            save={save}
            slug={trFill("Баннер: {0}", side.label)}
            label={tr("Нарисовать в студии")}
            caption={tr("Кисть, слои, текст")}
          />
        </V1Field>
      </V1Fine>
    </>
  );
}

/**
 * «Один баннер на все четыре стороны» — у «Всё сразу»: одна картинка и одни настройки на каждую сторону, каждая берёт из неё свой
 * кусок (прежнее «Все четыре стороны сразу»). `ids` — стороны этого здания.
 */
export function BannerAllV1({ ids, project, onSide, onNotice }) {
  useTr();
  const items = ids.map((id) => project.sides[id]);
  const set = (patch, step) =>
    onSide(ids, patch, `${tr("Все стороны")}: ${step}`);
  const picker = useImagePick(
    saveWallImage,
    (saved) => set({ mode: "banner", image: saved }, "баннер"),
    onNotice,
    tr("Свой баннер"),
  );
  const first = items[0];
  const shared =
    first?.mode === "banner" &&
    first.image?.asset &&
    items.every(
      (item) =>
        item.mode === "banner" && item.image?.asset === first.image.asset,
    )
      ? first
      : null;
  const stock = items.every((item) => item.mode === "standard");
  return (
    <>
      {picker.node}
      <V1Gallery
        label={tr("Один баннер на все четыре стороны")}
        own={{
          label: tr("Свой баннер"),
          onClick: picker.open,
          disabled: picker.busy,
        }}
        items={[
          {
            id: "standard",
            label: tr("Как в игре"),
            icon: <GameController aria-hidden="true" />,
          },
          ...(shared
            ? [
                {
                  id: "banner",
                  label: shared.image.name || tr("Свой баннер"),
                  image: <AssetPicture asset={shared.image.asset} />,
                },
              ]
            : []),
        ]}
        value={stock ? "standard" : shared ? "banner" : null}
        onChange={(id) =>
          id === "standard" && set({ mode: "standard" }, "как в игре")
        }
      />
      {shared ? (
        <SurfaceFit
          fit={shared.fit}
          onFit={(fit) => set({ fit }, "подгонка")}
          background={
            shared.fit === "contain"
              ? {
                  value: shared.background,
                  swatches: BUILDING_SWATCHES,
                  onChange: (background) => set({ background }, "фон"),
                }
              : null
          }
        />
      ) : null}
    </>
  );
}

/** Одна сторона щита на крыше в раскрытой строке; `boards` — все стороны щитов (для «Это фото на все стороны щитов»). */
export function BillboardV1({
  place,
  board,
  boards,
  project,
  onBillboard,
  onNotice,
}) {
  useTr();
  const item = project.billboards[board.id];
  const photo = item.mode === "image" ? item.image : NO_IMAGE;
  const set = (patch, step) =>
    onBillboard(board.id, patch, `${board.label}: ${step}`);
  const others = boards.filter((entry) => entry.id !== board.id);
  const picker = useImagePick(
    saveHangarEmblem,
    (image) => set({ mode: "image", image }, "фото"),
    onNotice,
    tr("Своё фото"),
  );
  return (
    <>
      {picker.node}
      <V1Gallery
        label={tr("Фото")}
        note={pixelsText(board.pixels)}
        own={{
          label: tr("Своё фото"),
          onClick: picker.open,
          disabled: picker.busy,
        }}
        items={[
          {
            id: "standard",
            label: tr("Как в игре"),
            icon: <GameController aria-hidden="true" />,
          },
          ...(item.image?.asset
            ? [
                {
                  id: "image",
                  label: item.image?.name || tr("Своё фото"),
                  image: <AssetPicture asset={item.image?.asset} />,
                },
              ]
            : []),
        ]}
        value={
          item.mode === "standard" ? "standard" : photo.asset ? "image" : null
        }
        onChange={(id) =>
          id === "standard"
            ? set({ mode: "standard" }, "как в игре")
            : set({ mode: "image" }, "фото")
        }
      />
      <V1Fine columns={1} defaultOpen>
        {photo.asset ? (
          <SurfaceFit
            fit={item.fit}
            onFit={(fit) => set({ fit }, "подгонка")}
            background={
              item.fit === "contain"
                ? {
                    value: item.background,
                    swatches: BUILDING_SWATCHES,
                    onChange: (background) => set({ background }, "фон"),
                  }
                : null
            }
          />
        ) : null}
        <V1Field label={tr("Студия")} wide>
          <StudioPictureButton
            getSurface={() =>
              buildingBoardSurface(place, board.id, { project })
            }
            image={photo}
            onImage={(image) => set({ mode: "image", image }, "фото")}
            onNotice={onNotice}
            slug={trFill("Фото: {0}", board.label)}
            label={tr("Нарисовать в студии")}
            caption={tr("Кисть, слои, текст")}
          />
        </V1Field>
        {photo.asset && others.length ? (
          <V1Field wide>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                onBillboard(
                  others.map((entry) => entry.id),
                  {
                    mode: "image",
                    image: item.image,
                    fit: item.fit,
                    background: item.background,
                  },
                  "Щиты: это фото на все стороны",
                )
              }
            >
              {tr("Это фото на все стороны щитов")}
            </Button>
          </V1Field>
        ) : null}
      </V1Fine>
    </>
  );
}
