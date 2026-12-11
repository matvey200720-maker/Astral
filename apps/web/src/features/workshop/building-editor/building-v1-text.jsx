/*
 * Надпись и таблички здания в виде V1 (слово владельца 10.12.2026, только альфа; эталон — `V1-4.png` Мегамолла и Ашана).
 * Прежние органы (`TextControls`, `SignPlaces` в `BuildingInspector`) не тронуты: здесь те же правки той же работы.
 *
 * В раскрытой строке: галерея «Вид» («+ Свой текст» и «Как в игре»), при своём тексте — строки текста, галерея «Шрифт», свой шрифт
 * файлом, цвет букв кружками, «Тонкая настройка» (буквы, обводка, фон, плашка). Убрать буквы — «⋯ → Скрыть» у строки. У таблички
 * с несколькими местами — «Места: Все такие / По одному»: любому месту свой текст (прежние `signPlaces`).
 */

import { useMemo, useState } from "react";
import {
  BUILDING_SIDE_IDS,
  BUILDING_TEXT_LIMIT,
  BUILDING_TITLE_SIZE,
  buildingSide,
  buildingSignPlaceKey,
} from "@modovik/climb-contract/recolor/buildings";
import Button from "../../../components/ui/Button.jsx";
import ColorField from "../../../components/ui/ColorField.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Select from "../../../components/ui/Select.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import TextField from "../../../components/ui/TextField.jsx";
import { GameController, TextAa } from "../../../components/ui/icons.jsx";
import { V1Field, V1Fine, V1Gallery } from "../../../components/ui/v1/index.js";
import FontSources from "../emblem/FontSources.jsx";
import {
  BUILDING_SWATCHES,
  FONT_OPTIONS,
  TEXT_BACKGROUND_OPTIONS,
  TEXT_STYLE_OPTIONS,
  metresText,
} from "./building-text.js";
import { trFill } from "../../../locales/tr-fill.js";
import { tr, useTr } from "../../../locales/ui.js";

/* Своя надпись задана: режим «Свой текст» и хоть одна строка не пуста (как `textIsStock` работы). */
export const textChanged = (settings) =>
  settings?.mode === "hidden" ||
  (settings?.mode === "text" &&
    (settings.lines || []).some((line) => line.trim()));

/** То же, что `textMeta`, строкой — для подсказки строки. */
export function textMetaText(settings, defaults = "") {
  if (settings?.mode === "hidden") return tr("Скрыто");
  const own =
    settings?.mode === "text"
      ? (settings.lines || []).filter((line) => line.trim()).join(" ")
      : "";
  if (own) return own;
  return defaults
    ? `${tr("Как в игре")} · ${defaults.split("\n").join(" ")}`
    : tr("Как в игре");
}

/** Что стоит у надписи — подписью строки: «Как в игре» или свой текст (данные — прописными, как на фасаде). Скрытую надпись
 * показывает перечёркнутый глаз строки, подписи у неё нет. */
export function textMeta(settings, defaults = "") {
  if (settings?.mode === "hidden") return null;
  if (settings?.mode === "text") {
    const own = (settings.lines || []).filter((line) => line.trim()).join(" ");
    if (own) return <span data-audit-ignore="caps">{own}</span>;
  }
  return defaults ? (
    <>
      {tr("Как в игре")} ·{" "}
      <span data-audit-ignore="caps">{defaults.replace(/\n/g, " ")}</span>
    </>
  ) : (
    tr("Как в игре")
  );
}

/**
 * Органы надписи в раскрытой строке.
 * - `settings` — запись надписи или таблички; `title` — имя для шагов истории; `lines`, `defaults` — строки и слова игры.
 * - `opaque` — лист без прозрачности (буквы на плашке цветом): выбора фона нет, цвет плашки — всегда.
 * - `plate` — надпись-плашка здания без своей надписи: `{ placing, onPlacing }` (место ставится в кадре, высота букв).
 */
export function TextV1({
  settings,
  title,
  lines = 1,
  defaults = "",
  opaque = false,
  plate = null,
  onChange,
}) {
  useTr();
  const own = settings.mode === "text";
  const fonts = [
    ...FONT_OPTIONS.map(([id, label]) => ({
      id,
      label: tr(label),
      icon: <TextAa aria-hidden="true" />,
    })),
    ...(settings.fontAsset
      ? [
          {
            id: "custom",
            label: `${tr("Свой шрифт")}: ${settings.fontName || tr("шрифт")}`,
            icon: <TextAa aria-hidden="true" />,
          },
        ]
      : []),
  ];
  return (
    <>
      <V1Gallery
        label={tr("Вид")}
        own={{
          label: tr("Свой текст"),
          onClick: () => onChange({ mode: "text" }, `${title}: режим`),
        }}
        items={[
          {
            id: "standard",
            label: tr("Как в игре"),
            icon: <GameController aria-hidden="true" />,
          },
        ]}
        value={settings.mode === "standard" ? "standard" : null}
        onChange={() => onChange({ mode: "standard" }, `${title}: режим`)}
      />
      {own ? (
        <>
          {Array.from({ length: lines }, (_, index) => (
            <TextField
              key={index}
              label={lines > 1 ? trFill("Строка {0}", index + 1) : tr("Текст")}
              value={settings.lines[index] || ""}
              maxLength={BUILDING_TEXT_LIMIT}
              placeholder={defaults.split("\n")[index] || ""}
              onChange={(value) =>
                onChange(
                  {
                    lines: settings.lines.map((line, at) =>
                      at === index ? value : line,
                    ),
                  },
                  `${title}: текст`,
                )
              }
            />
          ))}
          <V1Gallery
            label={tr("Шрифт")}
            items={fonts}
            value={settings.font}
            onChange={(font) => onChange({ font }, `${title}: шрифт`)}
          />
          <FontSources
            onFont={(font) =>
              onChange({ font: "custom", ...font }, `${title}: шрифт`)
            }
          />
          <V1Field label={tr("Цвет букв")}>
            <ColorSwatches
              label={`${title} · ${tr("Цвет букв")}`}
              colours={BUILDING_SWATCHES}
              value={settings.colour}
              onChange={(colour) =>
                colour && onChange({ colour }, `${title}: цвет`)
              }
            />
          </V1Field>
          <V1Fine columns={1} defaultOpen>
            {plate ? (
              <>
                <Slider
                  label={tr("Высота букв")}
                  value={settings.size}
                  min={BUILDING_TITLE_SIZE[0]}
                  max={BUILDING_TITLE_SIZE[1]}
                  step={0.5}
                  format={metresText}
                  onChange={(size) => onChange({ size }, "Надпись: высота")}
                />
                <V1Field wide>
                  <Button
                    size="sm"
                    variant={plate.placing ? "primary" : "secondary"}
                    aria-pressed={plate.placing}
                    onClick={() => plate.onPlacing(!plate.placing)}
                  >
                    {plate.placing ? tr("Готово") : tr("Ставить в кадре")}
                  </Button>
                </V1Field>
              </>
            ) : null}
            <SegmentedControl
              label={tr("Буквы")}
              size="sm"
              options={TEXT_STYLE_OPTIONS.map((option) => ({
                ...option,
                label: tr(option.label),
              }))}
              value={settings.style}
              onChange={(style) => onChange({ style }, `${title}: буквы`)}
            />
            {settings.style !== "neon" ? (
              <ColorField
                label={tr("Обводка")}
                value={settings.outline}
                swatches={BUILDING_SWATCHES}
                editable
                onChange={(outline) =>
                  onChange({ outline }, `${title}: обводка`)
                }
              />
            ) : null}
            {!opaque ? (
              <SegmentedControl
                label={tr("Фон")}
                size="sm"
                options={TEXT_BACKGROUND_OPTIONS.map((option) => ({
                  ...option,
                  label: tr(option.label),
                }))}
                value={settings.background}
                onChange={(background) =>
                  onChange({ background }, `${title}: фон`)
                }
              />
            ) : null}
            {opaque || settings.background === "colour" ? (
              <ColorField
                label={tr("Цвет плашки")}
                value={settings.backgroundColour}
                swatches={BUILDING_SWATCHES}
                editable
                onChange={(backgroundColour) =>
                  onChange({ backgroundColour }, `${title}: плашка`)
                }
              />
            ) : null}
          </V1Fine>
        </>
      ) : null}
    </>
  );
}

/*
 * Места по сторонам здания и слева направо, как их видно снаружи (тот же порядок, что у прежних «По одному»): номер места идёт
 * по фасаду, подпись говорит, на какой оно стороне.
 */
function orderedSpots(place, target) {
  const sides = BUILDING_SIDE_IDS.map((id, order) => ({
    id,
    order,
    side: buildingSide(place, id),
  })).filter((item) => item.side?.normal);
  const placed = target.places.map((spot, index) => {
    const normal = spot.normal || [0, 0, 1];
    const best = sides.reduce((found, item) => {
      const dot =
        item.side.normal[0] * normal[0] + item.side.normal[1] * normal[1];
      return !found || dot > found.dot ? { ...item, dot } : found;
    }, null);
    const along = best
      ? (spot.point?.[0] || 0) * best.side.normal[1] -
        (spot.point?.[1] || 0) * best.side.normal[0]
      : index;
    return { key: buildingSignPlaceKey(target.id, spot), side: best, along };
  });
  return placed
    .sort(
      (left, right) =>
        (left.side?.order ?? 9) - (right.side?.order ?? 9) ||
        left.along - right.along,
    )
    .map((item, index) => ({
      key: item.key,
      index,
      hint: item.side?.side?.label || "",
    }));
}

/**
 * «Места» таблички с несколькими местами: «Все такие» — правка ложится на все её места; «По одному» — место списком и его своя
 * надпись (или «Как табличка»). Вид — состояние строки; правки — прежние `onSignPlace(ключ места, запись | null, шаг)`.
 */
export function SignPlacesV1({
  place,
  target,
  project,
  opaque,
  lines,
  defaults,
  onSignPlace,
}) {
  useTr();
  const [scope, setScope] = useState("all");
  const spots = useMemo(() => orderedSpots(place, target), [place, target]);
  const [selected, setSelected] = useState("");
  const chosen = spots.find((item) => item.key === selected) || spots[0];
  const settings = chosen ? project.signPlaces?.[chosen.key] : null;
  const name = (index) => trFill("{0}: место {1}", tr(target.label), index + 1);
  return (
    <>
      <SegmentedControl
        label={tr("Места")}
        size="sm"
        options={[
          { value: "all", label: tr("Все такие") },
          { value: "one", label: tr("По одному") },
        ]}
        value={scope}
        onChange={setScope}
      />
      {scope === "one" && chosen ? (
        <>
          <Select
            label={tr("Место")}
            value={chosen.key}
            options={spots.map((item) => [
              item.key,
              [
                trFill("Место {0}", item.index + 1),
                item.hint ? tr(item.hint) : "",
                project.signPlaces?.[item.key] ? tr("Своя надпись") : "",
              ]
                .filter(Boolean)
                .join(" · "),
            ])}
            onChange={setSelected}
          />
          <SegmentedControl
            label={trFill("Место {0}", chosen.index + 1)}
            size="sm"
            options={[
              { value: "sign", label: tr("Как табличка") },
              { value: "own", label: tr("Своя надпись") },
            ]}
            value={settings ? "own" : "sign"}
            onChange={(value) =>
              onSignPlace(
                chosen.key,
                value === "own" ? { ...project.signs[target.id] } : null,
                `${name(chosen.index)}: ${value === "own" ? tr("своя надпись") : tr("как табличка")}`,
              )
            }
          />
          {settings ? (
            <TextV1
              settings={settings}
              title={name(chosen.index)}
              lines={lines}
              opaque={opaque}
              defaults={defaults}
              onChange={(patch, step) => onSignPlace(chosen.key, patch, step)}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}
