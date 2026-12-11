/*
 * Остановки и будки в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/busstops/V1*.png`). Прежняя панель (`BusStopsInspector`, `BoothsInspector`, вкладки «Что правим» и
 * «Какие остановки» над кадром, «Шаблоны») не тронута: этот вид включает `workshopV1Enabled()` у входа в `BusStopsStudio`.
 *
 * Один список вместо вкладок: «Всё сразу» (одна реклама на все остановки, готовый вид остановок и будок снимками моделей,
 * каркас всех остановок одним цветом, прозрачность), части остановки, виды остановок, будки и части будки. Раскрытая строка
 * решает, что в кадре: остановки или будки и какой вид.
 *
 * Выделение на кадре: часть, вид или будка — одни из многих, тонкий контур; «Всё сразу» — без подсветки.
 */

import { useState } from "react";
import {
  BUSSTOPS_PRESETS,
  BUSSTOP_OPACITY,
  BUSSTOP_TYPES,
  applyBusStopsPreset,
  busStopsProjectIsStock,
  createBusStopsProject,
  matchingBusStopsPreset,
  normalizeBusStopsProject,
} from "@modovik/climb-contract/recolor/busstops";
import {
  BOOTHS_PRESETS,
  BOOTH_TYPES,
  applyBoothsPreset,
  createBooths,
  matchingBoothsPreset,
} from "@modovik/climb-contract/recolor/busstop-booths";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  Bus,
  Door,
  ImageSquare,
  Storefront,
} from "../../../components/ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import { BoothsArt } from "./BoothsPresets.jsx";
import { BusStopsArt } from "./BusStopsPresets.jsx";
import {
  boothEditedLook,
  boothFollowsAll,
  boothPartLabel,
  boothPartsOfTarget,
  boothSurfaceModeOptions,
  boothTargetLabel,
} from "./booths-text.js";
import {
  BUSSTOPS_SCENE_URL,
  BUSSTOP_SWATCHES,
  SURFACE_MODE_OPTIONS,
  busStopGifNote,
  editedLook,
  partLabel,
  partsOfTarget,
  percentText,
  targetFollowsAll,
  targetLabel,
} from "./busstops-text.js";
import {
  BoothPartV1,
  SurfaceV1,
  partSwatch,
  surfaceText,
} from "./busstops-v1-parts.jsx";
import { tr, useTr } from "../../../locales/ui.js";

/* Снимок модели во всю плитку: рамка картинки плитки дизайн-системы растягивает холст снимка. */
const FILL = Object.freeze({
  gridArea: "1 / 1",
  width: "100%",
  height: "100%",
});

/** Что в кадре у раскрытой строки: `{ object: "stops" | "booths", target, part }` или `null` («Всё сразу», ничего не открыто). */
export function busStopsV1Focus(row) {
  if (typeof row !== "string") return null;
  const [kind, id] = row.split(":");
  if (kind === "stop") return { object: "stops", target: "all", part: id };
  if (kind === "type") return { object: "stops", target: id, part: null };
  if (kind === "booth") return { object: "booths", target: id, part: null };
  if (kind === "boothpart")
    return { object: "booths", target: "all", part: id };
  return null;
}

/** Строка, которую раскрывает щелчок по части в кадре. */
export function busStopsV1RowOfAim(aim, booths) {
  if (booths)
    return aim.target === "all"
      ? `boothpart:${aim.part}`
      : `booth:${aim.target}`;
  return aim.target === "all" ? `stop:${aim.part}` : `type:${aim.target}`;
}

/** Правило выделения на кадре: часть, вид и будка — одни из многих (тонкий контур); «Всё сразу» — без подсветки. */
export const busStopsV1Selection = (row) =>
  busStopsV1Focus(row) ? "outline" : "none";

const stopsPresetItems = () =>
  BUSSTOPS_PRESETS.map((preset) => ({
    id: preset.id,
    label: tr(preset.label),
    title: tr(preset.description),
    image: (
      <span className="ui-choice-media" style={FILL}>
        <BusStopsArt
          project={applyBusStopsPreset(createBusStopsProject(), preset.id)}
        />
      </span>
    ),
  }));
const boothsPresetItems = () =>
  BOOTHS_PRESETS.map((preset) => ({
    id: preset.id,
    label: tr(preset.label),
    title: tr(preset.description),
    image: (
      <span className="ui-choice-media" style={FILL}>
        <BoothsArt booths={applyBoothsPreset(createBooths(), preset.id)} />
      </span>
    ),
  }));

/* Часть остановки у вида (или у всех): строка — что стоит, кружок цвета, «⋯ → Вернуть как было». */
function stopStudio(target, part, title) {
  if (target !== "all") return null;
  return {
    id: `busstops:${target}:${part}:sheet`,
    title: `${tr("Остановки")} · ${title}`,
    scene: BUSSTOPS_SCENE_URL,
    match: (info) => info.group === part,
    path: ["all", "parts", part],
    prepare: null,
    hint: { part },
  };
}

/* Вид остановки или будка: «Как у всех» или свой облик, а свой — часть за частью. */
function OwnTypeBody({
  own,
  allLabel,
  parts,
  partName,
  onOwn,
  renderPart,
  extra = null,
}) {
  useTr();
  const [page, setPage] = useState(parts[0]);
  const part = parts.includes(page) ? page : parts[0];
  return (
    <>
      <SegmentedControl
        label={tr("Облик")}
        size="sm"
        options={[
          { value: "all", label: allLabel },
          { value: "own", label: tr("Свой облик") },
        ]}
        value={own ? "own" : "all"}
        onChange={(value) => onOwn(value === "own")}
      />
      {own ? (
        <>
          {parts.length > 1 ? (
            <SegmentedControl
              label={tr("Часть")}
              size="sm"
              options={parts.map((id) => ({ value: id, label: partName(id) }))}
              value={part}
              onChange={setPage}
            />
          ) : null}
          {renderPart(part)}
          {extra}
        </>
      ) : null}
    </>
  );
}

/**
 * Панель слоёв остановок и будок (вид V1).
 * - `open` / `onOpen(id | null)` — раскрытая строка (её держит студия: по ней что в кадре и правило выделения).
 * - `onDropImage(вид, часть, patch, шаг)`, `onBoothDropImage(…)` — корзинка своей картинки у вида остановки и у будки
 *   (снимает «свой облик», если правок у вида не осталось); у «Всех» — обычной правкой части.
 * - остальное — прежние правки студии: `onSurface`, `onOpacity`, `onOwn`, `onTargetStandard`, `onPreset`, `onBoothSurface`,
 *   `onBoothOwn`, `onBoothTargetStandard`, `onBoothPreset`; `onReset()` — «Как в игре» всей работы (низ списка).
 */
export default function BusStopsLayersV1(props) {
  useTr();
  const { project, open, onOpen, onNotice } = props;
  const normal = normalizeBusStopsProject(project);
  const all = editedLook(normal, "all");
  const booths = normal.booths;
  const boothsAll = boothEditedLook(booths, "all");
  const stopsPreset = matchingBusStopsPreset(normal);
  const boothsPreset = matchingBoothsPreset(booths);
  const poster = all.parts.poster;
  const frameLook = normalizeColourEffect(all.parts.frame.look);
  const stopParts = partsOfTarget("all");
  const boothParts = boothPartsOfTarget("all");

  const stopChanged = stopParts.filter(
    (part) => all.parts[part].mode !== "standard",
  ).length;
  const typeOwn = BUSSTOP_TYPES.filter(
    (type) => !targetFollowsAll(normal, type.id),
  ).length;
  const boothOwn = BOOTH_TYPES.filter(
    (type) => !boothFollowsAll(booths, type.id),
  ).length;
  const boothChanged = boothParts.filter(
    (part) => boothsAll.parts[part].mode !== "standard",
  ).length;
  const changed =
    stopChanged +
    typeOwn +
    boothOwn +
    boothChanged +
    (all.opacity !== BUSSTOP_OPACITY.standard ? 1 : 0);

  const posterChange = (patch, label) =>
    props.onSurface("all", "poster", patch, label);

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={
            changed || !busStopsProjectIsStock(normal)
              ? props.onReset
              : undefined
          }
        />
      }
    >
      <V1AllAtOnce
        summary={`${tr("Одна реклама на все остановки")} · ${tr("Готовый вид")} · ${tr("Прозрачность")}`}
        applied={Boolean(
          (stopsPreset && stopsPreset !== "game") ||
          (boothsPreset && boothsPreset !== "game"),
        )}
      >
        <SurfaceV1
          title={tr("Реклама")}
          label={tr("Одна реклама на все остановки")}
          settings={poster}
          modes={SURFACE_MODE_OPTIONS.filter(([value]) =>
            ["standard", "image"].includes(value),
          )}
          swatches={BUSSTOP_SWATCHES}
          gif
          gifNote={busStopGifNote(normal, "all")}
          onChange={posterChange}
          onNotice={onNotice}
        />
        <V1Gallery
          label={tr("Готовый вид остановок")}
          items={stopsPresetItems()}
          value={stopsPreset}
          onChange={(id) => {
            const preset = BUSSTOPS_PRESETS.find((item) => item.id === id);
            if (preset) props.onPreset(preset);
          }}
        />
        <V1Gallery
          label={tr("Готовый вид будок")}
          items={boothsPresetItems()}
          value={boothsPreset}
          onChange={(id) => {
            const preset = BOOTHS_PRESETS.find((item) => item.id === id);
            if (preset) props.onBoothPreset(preset);
          }}
        />
        <V1Field label={tr("Каркас всех остановок")}>
          <ColorSwatches
            label={tr("Каркас всех остановок")}
            colours={BUSSTOP_SWATCHES}
            value={all.parts.frame.mode === "colour" ? frameLook.colour : null}
            onChange={(colour) =>
              colour &&
              props.onSurface(
                "all",
                "frame",
                {
                  mode: "colour",
                  look: normalizeColourEffect({
                    ...frameLook,
                    mode: "solid",
                    colour,
                  }),
                },
                `${tr(partLabel("frame"))}: ${tr("цвет")}`,
              )
            }
          />
        </V1Field>
        <Slider
          label={tr("Прозрачность всех остановок")}
          value={BUSSTOP_OPACITY.max - all.opacity}
          min={0}
          max={BUSSTOP_OPACITY.max - BUSSTOP_OPACITY.min}
          step={1}
          format={percentText}
          onChange={(clear) =>
            props.onOpacity("all", BUSSTOP_OPACITY.max - clear, "Прозрачность")
          }
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Части остановки")}>
        {stopParts.map((part) => {
          const settings = all.parts[part];
          const title = tr(partLabel(part));
          return (
            <V1Row
              key={part}
              id={`stop:${part}`}
              title={title}
              meta={surfaceText(settings, SURFACE_MODE_OPTIONS)}
              thumb={<Bus aria-hidden="true" />}
              swatch={partSwatch(settings)}
              changed={settings.mode !== "standard"}
              menu={{
                onColor: () => onOpen(`stop:${part}`),
                onReset:
                  settings.mode !== "standard"
                    ? () =>
                        props.onSurface(
                          "all",
                          part,
                          { mode: "standard" },
                          `${title}: ${tr("как в игре")}`,
                        )
                    : undefined,
              }}
            >
              <SurfaceV1
                title={title}
                settings={settings}
                modes={SURFACE_MODE_OPTIONS}
                swatches={BUSSTOP_SWATCHES}
                studio={stopStudio("all", part, title)}
                gif={part === "poster"}
                gifNote={part === "poster" ? busStopGifNote(normal, "all") : ""}
                onChange={(patch, label) =>
                  props.onSurface("all", part, patch, label)
                }
                onNotice={onNotice}
              />
            </V1Row>
          );
        })}
      </V1Group>
      <V1Group title={tr("Виды остановок")}>
        {BUSSTOP_TYPES.map((type) => {
          const own = !targetFollowsAll(normal, type.id);
          const look = editedLook(normal, type.id);
          return (
            <V1Row
              key={type.id}
              id={`type:${type.id}`}
              title={targetLabel(type.id)}
              meta={own ? tr("Свой облик") : tr("Как у всех остановок")}
              thumb={<Bus aria-hidden="true" />}
              changed={own}
              menu={{
                onReset: own ? () => props.onOwn(type.id, false) : undefined,
              }}
            >
              <OwnTypeBody
                own={own}
                allLabel={tr("Как у всех остановок")}
                parts={partsOfTarget(type.id)}
                partName={(id) => tr(partLabel(id))}
                onOwn={(on) => props.onOwn(type.id, on)}
                renderPart={(part) => (
                  <SurfaceV1
                    key={`${type.id}:${part}`}
                    title={tr(partLabel(part))}
                    settings={look.parts[part]}
                    modes={SURFACE_MODE_OPTIONS}
                    swatches={BUSSTOP_SWATCHES}
                    gif={part === "poster"}
                    gifNote={
                      part === "poster" ? busStopGifNote(normal, type.id) : ""
                    }
                    onChange={(patch, label) =>
                      props.onSurface(type.id, part, patch, label)
                    }
                    onDropImage={
                      props.onDropImage
                        ? (patch, label) =>
                            props.onDropImage(type.id, part, patch, label)
                        : null
                    }
                    onNotice={onNotice}
                  />
                )}
                extra={
                  <Slider
                    label={tr("Прозрачность")}
                    value={BUSSTOP_OPACITY.max - look.opacity}
                    min={0}
                    max={BUSSTOP_OPACITY.max - BUSSTOP_OPACITY.min}
                    step={1}
                    format={percentText}
                    onChange={(clear) =>
                      props.onOpacity(
                        type.id,
                        BUSSTOP_OPACITY.max - clear,
                        "Прозрачность",
                      )
                    }
                  />
                }
              />
            </V1Row>
          );
        })}
      </V1Group>
      <V1Group title={tr("Будки")}>
        {BOOTH_TYPES.map((type) => {
          const own = !boothFollowsAll(booths, type.id);
          const look = boothEditedLook(booths, type.id);
          return (
            <V1Row
              key={type.id}
              id={`booth:${type.id}`}
              title={boothTargetLabel(type.id)}
              meta={own ? tr("Свой облик") : tr("Как у обеих будок")}
              thumb={<Door aria-hidden="true" />}
              changed={own}
              menu={{
                onReset: own
                  ? () => props.onBoothOwn(type.id, false)
                  : undefined,
              }}
            >
              <OwnTypeBody
                own={own}
                allLabel={tr("Как у обеих будок")}
                parts={boothPartsOfTarget(type.id)}
                partName={boothPartLabel}
                onOwn={(on) => props.onBoothOwn(type.id, on)}
                renderPart={(part) => (
                  <BoothPartV1
                    key={`${type.id}:${part}`}
                    id={part}
                    settings={look.parts[part]}
                    onChange={(patch, label) =>
                      props.onBoothSurface(type.id, part, patch, label)
                    }
                    onDropImage={
                      props.onBoothDropImage
                        ? (patch, label) =>
                            props.onBoothDropImage(type.id, part, patch, label)
                        : null
                    }
                    onNotice={onNotice}
                  />
                )}
              />
            </V1Row>
          );
        })}
      </V1Group>
      <V1Group title={tr("Части будки")}>
        {boothParts.map((part) => {
          const settings = boothsAll.parts[part];
          const title = boothPartLabel(part);
          return (
            <V1Row
              key={part}
              id={`boothpart:${part}`}
              title={title}
              meta={surfaceText(settings, boothSurfaceModeOptions(part))}
              thumb={
                part === "signs" || part === "notices" ? (
                  <ImageSquare aria-hidden="true" />
                ) : (
                  <Storefront aria-hidden="true" />
                )
              }
              swatch={partSwatch(settings)}
              changed={settings.mode !== "standard"}
              menu={{
                onColor: () => onOpen(`boothpart:${part}`),
                onReset:
                  settings.mode !== "standard"
                    ? () =>
                        props.onBoothSurface(
                          "all",
                          part,
                          { mode: "standard" },
                          `${title}: ${tr("как в игре")}`,
                        )
                    : undefined,
              }}
            >
              <BoothPartV1
                id={part}
                settings={settings}
                onChange={(patch, label) =>
                  props.onBoothSurface("all", part, patch, label)
                }
                onNotice={onNotice}
              />
            </V1Row>
          );
        })}
      </V1Group>
    </V1Layers>
  );
}
