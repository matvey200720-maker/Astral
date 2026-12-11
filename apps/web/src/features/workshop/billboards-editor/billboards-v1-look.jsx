/*
 * Облик щита и полотна в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/billboards/V1*.png`, `banners/V1*.png`). Общий у «Билбордов» и «Баннеров на зданиях», как прежний
 * `LookEditor`: расчёты те же (`useLookParts`), меняется только вид — галерея «Картинка» (+ своя, как в игре, готовые заливки),
 * палитра «Цвет» и тонкая настройка (подгонка, масштаб, сдвиг, фон, заливка вместо картинки, градиент, студия, кадр по центру).
 * Прежняя панель не тронута.
 *
 * Здесь же — «Рисунок на щите» в виде V1: чем рисовать галереей, цвет палитрой, размеры в тонкой настройке.
 */

import { useState } from "react";
import {
  BILLBOARD_BRUSH,
  BILLBOARD_DRAWING_FONTS,
  BILLBOARD_DRAWING_LIMITS,
  BILLBOARD_DRAWING_TOOLS,
  BILLBOARDS_PRESETS,
  billboard,
  billboardDrawingHas,
  billboardLookOf,
} from "@modovik/climb-contract/recolor/billboards";
import Button from "../../../components/ui/Button.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Select from "../../../components/ui/Select.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import TextField from "../../../components/ui/TextField.jsx";
import {
  Eraser,
  ImageSquare,
  PaintBrush,
  PaintBucket,
  TextT,
} from "../../../components/ui/icons.jsx";
import { V1Field, V1Fine, V1Gallery } from "../../../components/ui/v1/index.js";
import { Chip, useFilePick } from "../building-editor/building-v1-bits.jsx";
import FontSources from "../emblem/FontSources.jsx";
import { useOwnFontReady } from "../emblem/own-font.js";
import { HANGAR_EMBLEM_ACCEPT } from "../hangar-editor/hangar-emblem.js";
import { useLookParts } from "./BillboardsInspector.jsx";
import { BILLBOARD_SWATCHES, percentText, trFill } from "./billboards-text.js";
import { tr, useTr } from "../../../locales/ui.js";

/* Готовые заливки щита — бывшие наборы «Шаблонов» без своей картинки: цвет и градиент настоящие, из описи. */
const FILLS = Object.freeze(
  BILLBOARDS_PRESETS.filter((preset) =>
    ["colour", "gradient"].includes(preset.all?.mode),
  ),
);
const fillOf = (look) =>
  look.mode === "gradient"
    ? `linear-gradient(${look.direction === "down" ? "180deg" : "90deg"}, ${look.colour}, ${look.colour2})`
    : look.colour;
const sameFill = (look, preset) =>
  look.mode === preset.all.mode &&
  look.colour === preset.all.colour &&
  (preset.all.mode !== "gradient" ||
    (look.colour2 === preset.all.colour2 &&
      look.direction === preset.all.direction));

/** Что выбрано в галерее «Картинка»: как в игре, своя картинка или готовая заливка. */
export function billboardLookTile(look) {
  if (look.mode === "standard") return "standard";
  if (look.mode === "image" && look.image.asset) return "image";
  return FILLS.find((preset) => sameFill(look, preset))?.id || null;
}

/** Плитки готовых заливок (`{ id, label, title, image }`) — для «Картинки» щита и «Всё сразу». */
export const billboardFillItems = () =>
  FILLS.map((preset) => ({
    id: preset.id,
    label: tr(preset.label),
    title: tr(preset.description),
    image: <Chip fill={fillOf(preset.all)} />,
  }));

/** Готовая заливка по плитке — облик щита (`patch`). */
export const billboardFillPatch = (id) =>
  FILLS.find((preset) => preset.id === id)?.all || null;

const FILL_MODES = () => [
  { value: "colour", label: tr("Ровный цвет") },
  { value: "gradient", label: tr("Градиент") },
];

/**
 * Облик щита (полотна) в теле раскрытой строки. Свойства — как у прежнего `LookEditor`: `name`, `look`, `pixels`, `stockBoard`,
 * `studio`, `onChange(patch, шаг)`, `onNotice`, `gif`, `varied`, `inherited`, `notes`, `actions` (кнопки «как в игре» хозяина).
 */
export function BillboardLookV1(props) {
  useTr();
  const { look, notes = [] } = props;
  const parts = useLookParts(props);
  const { view } = parts;
  const picker = useFilePick(
    HANGAR_EMBLEM_ACCEPT,
    view.take,
    `${tr("Картинка")}: ${tr("Своя картинка")}`,
  );
  const items = [
    {
      id: "standard",
      label: tr("Как в игре"),
      image: view.current || undefined,
      icon: <ImageSquare aria-hidden="true" />,
    },
    ...billboardFillItems(),
  ];
  /* Своя картинка полотна — плиткой «своей» с корзинкой (правило владельца: на своём — корзинка, без подтверждения). */
  const mine = look.image.asset
    ? {
        id: "image",
        label: (
          <span data-audit-ignore="caps">
            {look.image.name || tr("Своя картинка")}
          </span>
        ),
        title: look.image.name || tr("Своя картинка"),
        image: view.url || undefined,
      }
    : null;
  /* Корзинка: картинка уходит из облика одним шагом «Отменить», выбранная — встаёт «Как в игре». Файл в хранилище окна
     остаётся (его может держать другое полотно, другая мастерская или «Отменить»), в игру уходит только то, на что
     ссылается работа. */
  const dropImage = () =>
    view.set(
      {
        image: { asset: "", name: "", width: 0, height: 0 },
        ...(look.mode === "image" ? { mode: "standard" } : {}),
      },
      tr("своя картинка удалена"),
    );
  const onTile = (id) => {
    if (id === "standard") view.set({ mode: "standard" }, tr("как в игре"));
    else if (id === "image") view.set({ mode: "image" }, tr("картинка"));
    else {
      const patch = billboardFillPatch(id);
      if (patch) view.set(patch, tr("заливка"));
    }
  };
  const filling = look.mode === "colour" || look.mode === "gradient";
  const fineCount =
    (parts.fit ? 1 : 0) +
    1 +
    (look.mode === "gradient" ? 1 : 0) +
    (parts.studio ? 1 : 0) +
    parts.actions.length;
  return (
    <>
      {picker.node}
      <V1Gallery
        label={tr("Картинка")}
        note={view.caption || null}
        own={{
          label: tr("Своя картинка"),
          onClick: picker.open,
          disabled: picker.busy,
        }}
        items={items}
        stockId="standard"
        mine={mine}
        onRemove={mine ? dropImage : undefined}
        value={billboardLookTile(look)}
        onChange={onTile}
      />
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={tr("Цвет щита")}
          colours={BILLBOARD_SWATCHES}
          value={look.mode === "colour" ? look.colour : null}
          onChange={(colour) =>
            colour && view.set({ mode: "colour", colour }, tr("цвет"))
          }
        />
      </V1Field>
      <V1Fine count={fineCount} columns={1}>
        {parts.fit}
        <SegmentedControl
          label={tr("Заливка вместо картинки")}
          size="sm"
          options={FILL_MODES()}
          value={filling ? look.mode : null}
          onChange={(mode) =>
            view.set(
              { mode },
              mode === "gradient" ? tr("Градиент") : tr("Ровный цвет"),
            )
          }
        />
        {parts.gradient.length ? (
          <V1Field label={tr("Градиент")} wide>
            {parts.gradient}
          </V1Field>
        ) : null}
        {parts.studio ? (
          <V1Field label={tr("Студия")} wide>
            {parts.studio}
          </V1Field>
        ) : null}
        {parts.actions.length ? (
          <div className="recolor-actions">
            {parts.actions.map((action) => (
              <Button
                key={action.id}
                size="sm"
                variant="secondary"
                title={action.title}
                onClick={action.onClick}
              >
                {action.label}
              </Button>
            ))}
          </div>
        ) : null}
        {notes.map((note, index) => (
          <p key={index} className="fx-hint">
            {note}
          </p>
        ))}
      </V1Fine>
    </>
  );
}

const TOOL_LABELS = Object.freeze({
  brush: "Кисть",
  eraser: "Ластик",
  fill: "Заливка",
  text: "Текст",
});
const TOOL_ICONS = Object.freeze({
  brush: PaintBrush,
  eraser: Eraser,
  fill: PaintBucket,
  text: TextT,
});
const FONT_LABELS = Object.freeze({
  sans: "Без засечек",
  serif: "С засечками",
  mono: "Моноширинный",
  display: "Плакатный",
});
const pixelsValue = (value) => `${Math.round(value)} px`;

/** «Рисунок на щите» в виде V1: те же настройки кисти, что у прежней панели «Рисунок» (`BillboardsDrawTool`). */
export function BillboardDrawV1({ project, boardId, brush, onBrush, onClear }) {
  useTr();
  useOwnFontReady(brush.font === "custom" ? brush.fontAsset : "");
  const [fontError, setFontError] = useState("");
  const board = billboard(boardId);
  if (!board)
    return (
      <p className="fx-hint">
        {tr("Щит не найден — выберите другой над кадром.")}
      </p>
    );
  const look = billboardLookOf(project, boardId);
  const drawn = billboardDrawingHas(look.drawing);
  const set = (patch) => onBrush({ ...brush, ...patch });
  const tools = BILLBOARD_DRAWING_TOOLS.map((tool) => {
    const Icon = TOOL_ICONS[tool];
    return {
      id: tool,
      label: tr(TOOL_LABELS[tool]),
      icon: Icon ? <Icon aria-hidden="true" /> : null,
    };
  });
  const painting = brush.tool === "brush" || brush.tool === "eraser";
  return (
    <>
      <V1Gallery
        label={tr("Чем рисовать")}
        items={tools}
        value={brush.tool}
        onChange={(tool) => set({ tool })}
      />
      {brush.tool !== "eraser" ? (
        <V1Field label={tr("Цвет")}>
          <ColorSwatches
            label={tr("Цвет кисти")}
            colours={BILLBOARD_SWATCHES}
            value={brush.colour}
            onChange={(colour) => colour && set({ colour })}
          />
        </V1Field>
      ) : null}
      {brush.tool === "text" ? (
        <>
          <TextField
            label={tr("Надпись")}
            value={brush.text}
            maxLength={BILLBOARD_DRAWING_LIMITS.text}
            placeholder={tr("Например: Мы открылись!")}
            onChange={(text) => set({ text })}
          />
          <Select
            label={tr("Шрифт")}
            value={brush.font}
            options={[
              ...BILLBOARD_DRAWING_FONTS.map((font) => [
                font,
                tr(FONT_LABELS[font]),
              ]),
              ...(brush.fontAsset
                ? [
                    [
                      "custom",
                      trFill("Свой шрифт: {0}", brush.fontName || tr("шрифт")),
                    ],
                  ]
                : []),
            ]}
            onChange={(font) => set({ font })}
          />
          <FontSources
            onFont={(picked) => {
              setFontError("");
              set({ font: "custom", ...picked });
            }}
            onNotice={(message) => setFontError(message)}
          />
          {fontError ? <p className="fx-hint">{fontError}</p> : null}
        </>
      ) : null}
      <V1Fine count={painting ? 3 : brush.tool === "text" ? 2 : 1} columns={1}>
        {painting ? (
          <>
            <Slider
              label={
                brush.tool === "eraser"
                  ? tr("Размер ластика")
                  : tr("Размер кисти")
              }
              value={brush.size}
              min={BILLBOARD_BRUSH.size.min}
              max={BILLBOARD_BRUSH.size.max}
              format={pixelsValue}
              onChange={(size) => set({ size })}
            />
            <Slider
              label={tr("Жёсткость")}
              value={brush.hardness}
              min={BILLBOARD_BRUSH.hardness.min}
              max={BILLBOARD_BRUSH.hardness.max}
              format={percentText}
              onChange={(hardness) => set({ hardness })}
            />
            <Slider
              label={tr("Непрозрачность")}
              value={brush.opacity}
              min={BILLBOARD_BRUSH.opacity.min}
              max={BILLBOARD_BRUSH.opacity.max}
              format={percentText}
              onChange={(opacity) => set({ opacity })}
            />
          </>
        ) : null}
        {brush.tool === "fill" ? (
          <Slider
            label={tr("Допуск")}
            value={brush.tolerance}
            min={BILLBOARD_BRUSH.tolerance.min}
            max={BILLBOARD_BRUSH.tolerance.max}
            format={percentText}
            onChange={(tolerance) => set({ tolerance })}
          />
        ) : null}
        {brush.tool === "text" ? (
          <>
            <Slider
              label={tr("Кегль")}
              value={brush.textSize}
              min={BILLBOARD_BRUSH.textSize.min}
              max={BILLBOARD_BRUSH.textSize.max}
              format={pixelsValue}
              onChange={(textSize) => set({ textSize })}
            />
            <SegmentedControl
              label={tr("Жирный")}
              size="sm"
              options={[
                { value: "on", label: tr("Вкл.") },
                { value: "off", label: tr("Выкл.") },
              ]}
              value={brush.bold ? "on" : "off"}
              onChange={(value) => set({ bold: value === "on" })}
            />
          </>
        ) : null}
      </V1Fine>
      {drawn ? (
        <V1Field label={tr("Рисунок")}>
          <Button size="sm" variant="secondary" onClick={onClear}>
            {tr("Очистить рисунок")}
          </Button>
        </V1Field>
      ) : null}
    </>
  );
}
