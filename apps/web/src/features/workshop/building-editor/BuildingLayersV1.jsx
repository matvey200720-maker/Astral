/*
 * Мегамолл и «Ашан / Икея» в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа;
 * эталон — `.local/design-1031/world/megamall/V1*.png` и `.../aushan/V1*.png`). Прежняя панель (`BuildingInspector`, рейка
 * инструментов, «Шаблоны») не тронута: этот вид включает `workshopV1Enabled()` у входа в `BuildingStudio`.
 *
 * Слои: «Всё сразу» (всё здание одним цветом, готовый вид здания картинками, один баннер на все стороны, отделка всего здания в
 * тонкой настройке), части здания, стороны, надписи и таблички, щиты на крыше, рисунки (картинки на стенах, эмблемы, свои надписи,
 * узоры), свои модели и предметы. Строка раскрывается вниз на месте; раскрытая строка берёт прежний инструмент редактора (кадр ведёт
 * камеру, выбор и щелчки как раньше), а щелчок по детали в кадре раскрывает её строку. Шаблонов нет: готовые виды — галереей в
 * «Всё сразу». Выключателей у строк нет: убрать надпись или табличку — «⋯ → Скрыть».
 *
 * Выделение на кадре (`buildingV1Selection`): здание целиком, стороны (у них своя рамка по синей стене), рисунки и модели — без
 * подсветки; часть здания, надпись, табличка, щит и предметы — одна из многих, поэтому тонкий контур.
 */

import { useEffect, useMemo, useRef } from "react";
import {
  BUILDING_LOGO_SIZE,
  BUILDING_SIDE_IDS,
  applyBuildingPreset,
  buildingBillboards,
  buildingInventory,
  buildingPlaceParts,
  buildingPresets,
  buildingSide,
  buildingSigns,
  buildingTitle,
  buildingTitleRetired,
  createBuildingProject,
  matchingBuildingPreset,
} from "@modovik/climb-contract/recolor/buildings";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import ListGroup, {
  ListRow,
  ListThumb,
} from "../../../components/ui/ListGroup.jsx";
import {
  Buildings,
  Car,
  Cube,
  CursorClick,
  House,
  ImageSquare,
  Images,
  Shapes,
  Square,
  SquaresFour,
  Sticker,
  Storefront,
  TextAa,
  TextT,
  Wall,
  Wrench,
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
import { V1HelpRow } from "../v1-world/row-parts-v1.jsx";
import EmblemSection from "../emblem/EmblemSection.jsx";
import { useHangarEmblemUrl } from "../hangar-editor/hangar-emblem.js";
import { buildingAimPart, buildingSignEntries } from "./building-aim.js";
import { BuildingArt } from "./BuildingPresets.jsx";
import { BUILDING_SWATCHES, partLabel } from "./building-text.js";
import { AssetPicture } from "./building-v1-bits.jsx";
import {
  FinishV1,
  finishText,
  useFinishPicture,
} from "./building-v1-finish.jsx";
import {
  BannerAllV1,
  BillboardV1,
  SideV1,
  sideChanged,
  sideText,
} from "./building-v1-places.jsx";
import {
  SignPlacesV1,
  TextV1,
  textChanged,
  textMeta,
  textMetaText,
} from "./building-v1-text.jsx";
import { tr, useTr } from "../../../locales/ui.js";

/* Снимок готового вида во всю плитку: рамка картинки плитки дизайн-системы (`.ui-choice-media` растягивает холст снимка). */
const FILL = Object.freeze({
  gridArea: "1 / 1",
  width: "100%",
  height: "100%",
});
/* Лист без прозрачности: буквы таблички встают на плашку цветом (как у прежней панели). */
const OPAQUE = /DXT1|BC1/i;
const PART_ICONS = Object.freeze({
  walls: Wall,
  accent: Storefront,
  roof: House,
  trim: Wrench,
  awnings: SquaresFour,
  ground: Car,
});

/*
 * Что есть у здания — один раз на место: части, стороны, щиты, надпись, буквы названия, таблички с их листами, готовые виды
 * (работа каждого вида — для плитки-снимка) и ключи строк.
 */
function buildingLayout(place) {
  const initial = createBuildingProject(place);
  const parts = buildingPlaceParts(place).map((part) => part.id);
  const follows = Object.keys(initial.parts).filter(
    (id) => initial.parts[id].mode === "building",
  );
  const sides = BUILDING_SIDE_IDS.map((id) => buildingSide(place, id)).filter(
    Boolean,
  );
  const boards = buildingBillboards(place);
  const title = buildingTitle(place);
  const titleOwn = title && !buildingTitleRetired(place) ? title : null;
  /* Штатная надпись без своего текста (MEGA MALL): строка с глазиком — видна или убрана. */
  const titleHide = title && buildingTitleRetired(place) ? title : null;
  const letters = buildingSigns(place).filter(
    (sign) => sign.tool === "title" && sign.covers?.length,
  );
  const textures = new Map(
    (buildingInventory(place)?.building?.textures || []).map((record) => [
      record.name,
      record,
    ]),
  );
  const signs = buildingSignEntries(place).map((entry) => {
    const sign = entry.sign;
    const covered = Boolean(!entry.target && sign?.covers?.length);
    return {
      id: entry.id,
      label: entry.label,
      /* Места по одному — у табличек со своими местами (пилон надписи их не делит). */
      target: entry.target?.source === "title" ? null : entry.target,
      places: entry.target
        ? entry.target.places.length
        : sign?.covers?.length || 0,
      lines: entry.target?.lines || sign?.lines || 1,
      defaults: (sign ? sign.text : title?.text) || "",
      opaque:
        covered ||
        (entry.target?.places || []).every((spot) =>
          OPAQUE.test(textures.get(spot.texture)?.format || ""),
        ),
    };
  });
  const presets = buildingPresets(place).map((preset) => ({
    preset,
    look: applyBuildingPreset(place, {}, preset.id),
  }));
  const rows = new Set([
    "all",
    ...parts.map((id) => `part:${id}`),
    ...sides.map((side) => `side:${side.id}`),
    ...boards.map((board) => `board:${board.id}`),
    ...(titleOwn || titleHide ? ["title"] : []),
    ...letters.map((sign) => `letters:${sign.id}`),
    ...signs.map((entry) => `sign:${entry.id}`),
    "texts",
    "emblems",
    "patterns",
    "models",
    "items",
  ]);
  return {
    initial,
    parts,
    follows,
    sides,
    boards,
    titleOwn,
    titleHide,
    letters,
    signs,
    presets,
    rows,
  };
}

/* Сколько вещей сцены у каждой части здания (тот же счёт, что у прежней шапки «Часть здания · 8 вещей»): один проход по сцене. */
function partCounts(place, asset) {
  const keys = new Map();
  if (!asset?.meshes) return new Map();
  const partOf = new Map();
  for (const mesh of asset.meshes) {
    if (!Number.isInteger(mesh.entity)) continue;
    if (!partOf.has(mesh.material))
      partOf.set(
        mesh.material,
        buildingAimPart(place, asset.materials?.[mesh.material] || null),
      );
    const part = partOf.get(mesh.material);
    if (!part) continue;
    if (!keys.has(part)) keys.set(part, new Set());
    keys.get(part).add(mesh.entity);
  }
  return new Map([...keys].map(([part, set]) => [part, set.size]));
}

/* Страница названия здания в прежнем «Тексте» — одна строка «Название» (или буквы названия), а не «Свои надписи». */
const toolKeyOf = (tool, textPage) =>
  tool === "title" || (tool === "text" && textPage === "title")
    ? "title-page"
    : tool;

/* Какой прежний инструмент держит строка. */
function toolKeyOfRow(row) {
  if (!row) return "";
  if (row === "all" || row === "walls-pictures" || row.startsWith("part:"))
    return "building";
  if (row.startsWith("side:")) return "sides";
  if (row.startsWith("board:")) return "billboards";
  if (row.startsWith("sign:")) return "signs";
  if (row === "title" || row.startsWith("letters:")) return "title-page";
  if (row === "texts") return "text";
  if (row === "emblems") return "emblem";
  return row;
}

/* Строка, которую раскрывает состояние редактора (взятый инструмент, часть, сторона, щит, табличка; щелчок в кадре). */
function rowOfState(
  layout,
  { tool, partPage, side, billboard, sign, textPage, aim },
) {
  let row = "all";
  if (tool === "building") row = partPage ? `part:${partPage}` : "all";
  else if (tool === "sides") row = `side:${side}`;
  else if (tool === "billboards") row = `board:${billboard}`;
  /* Табличка не из списка (по умолчанию запомнена первая табличка здания) — первая строка табличек, как у прежней панели. */
  else if (tool === "signs")
    row = layout.rows.has(`sign:${sign}`)
      ? `sign:${sign}`
      : `sign:${layout.signs[0]?.id}`;
  else if (toolKeyOf(tool, textPage) === "title-page")
    row = aim?.key?.startsWith("sign-")
      ? `letters:${aim.key.slice(5)}`
      : layout.titleOwn
        ? "title"
        : layout.letters[0]
          ? `letters:${layout.letters[0].id}`
          : "texts";
  else if (tool === "text") row = "texts";
  else if (tool === "emblem") row = "emblems";
  else row = tool;
  return layout.rows.has(row) ? row : "all";
}

/** Правило выделения на кадре для раскрытой строки: одна из многих — тонкий контур, остальное — без подсветки. */
export const buildingV1Selection = (row) =>
  row && /^(part:|sign:|letters:|board:|title$|items$)/.test(row)
    ? "outline"
    : "none";

/* Картинка на стене (3В): плашка по своей стене, снимается по одной. */
function WallRow({ wall, onRemove }) {
  useTr();
  const url = useHangarEmblemUrl(wall.asset);
  const [width, height] = wall.metres;
  return (
    <ListRow
      icon={<ImageSquare />}
      title={`${tr("Стена")}${wall.part ? ` · ${tr(partLabel(wall.part))}` : ""}`}
      caption={`${Math.round(width * 10) / 10} × ${Math.round(height * 10) / 10} ${tr("м")} · ${wall.width} × ${wall.height} px`}
      trailing={<ListThumb src={url} />}
      onClear={onRemove}
      clearLabel={tr("Убрать картинку со стены")}
      data-wall-plate={wall.id}
    />
  );
}

/* «Всё сразу»: одним действием на всё здание. */
function AllAtOnceV1({
  place,
  layout,
  project,
  commit,
  onBuilding,
  onSide,
  onPreset,
  onNotice,
  onWallPlace,
}) {
  useTr();
  const building = project.building;
  const look = normalizeColourEffect(building.look);
  const one =
    building.mode === "colour" &&
    look.mode === "solid" &&
    layout.follows.every((id) => project.parts[id]?.mode === "building");
  /* Отмеченный готовый вид — только пока «Всё сразу» раскрыто (у закрытой строки тела нет). */
  const current = useMemo(
    () => matchingBuildingPreset(place, project),
    [place, project],
  );
  const picture = useFinishPicture(building.image, onBuilding, onNotice);
  /* Всё здание одним цветом: цвет зданию, а стены, крыша, отделка и навесы снова идут за ним — одним шагом истории. */
  const paintAll = (colour) =>
    colour &&
    commit(
      (now) => ({
        ...now,
        building: {
          ...now.building,
          mode: "colour",
          look: normalizeColourEffect({
            ...normalizeColourEffect(now.building.look),
            mode: "solid",
            colour,
          }),
        },
        parts: Object.fromEntries(
          Object.entries(now.parts).map(([id, part]) => [
            id,
            layout.follows.includes(id) ? { ...part, mode: "building" } : part,
          ]),
        ),
      }),
      "Всё здание одним цветом",
    );
  return (
    <>
      {picture.node}
      <V1Field label={tr("Всё здание одним цветом")}>
        <ColorSwatches
          label={tr("Всё здание одним цветом")}
          colours={BUILDING_SWATCHES}
          value={one ? look.colour : null}
          onChange={paintAll}
        />
      </V1Field>
      <V1Gallery
        label={tr("Готовый вид")}
        own={{
          label: tr("Своя картинка"),
          onClick: picture.open,
          disabled: picture.busy,
        }}
        items={layout.presets.map(({ preset, look: preview }) => ({
          id: preset.id,
          /* Имя вида — название магазина («METRO», «IKEA»): прописные у него свои. */
          label: <span data-audit-ignore="caps">{tr(preset.label)}</span>,
          title: tr(preset.description),
          image: (
            <span className="ui-choice-media" style={FILL}>
              <BuildingArt place={place} project={preview} />
            </span>
          ),
        }))}
        value={current}
        onChange={(id) => {
          const found = layout.presets.find((entry) => entry.preset.id === id);
          if (found) onPreset(found.preset);
        }}
      />
      {layout.sides.length > 1 ? (
        <BannerAllV1
          ids={layout.sides.map((side) => side.id)}
          project={project}
          onSide={onSide}
          onNotice={onNotice}
        />
      ) : null}
      <V1Fine columns={1}>
        <FinishV1
          place={place}
          id="building"
          title={tr("Всё здание")}
          settings={building}
          project={project}
          ownPicture={false}
          swatches={false}
          fine={false}
          onChange={onBuilding}
          onNotice={onNotice}
          onWallPlace={onWallPlace}
        />
      </V1Fine>
    </>
  );
}

/**
 * Панель слоёв здания (вид V1).
 * - `open` / `onOpenChange(id | null)` — раскрытая строка (её держит студия: по ней правило выделения кадра).
 * - `nav` — состояние прежних инструментов `{ tool, partPage, side, billboard, sign, textPage, aim }`; `onTool`, `onPartPage`,
 *   `onSideId`, `onBillboardId`, `onSignId`, `onTextPage`, `onSwitch` — их прежние переключатели: строка берёт свой инструмент.
 * - правки — прежние действия студии (`commit`, `onBuilding`, `onPart`, `onSide`, `onBillboard`, `onTitle`, `onSign`,
 *   `onSignPlace`, `onStandard`, `onPreset`, `onWallPlace`, `onWallRemove`); `emblems` — `useEmblemEditor`;
 *   `stampPanel`, `modelsPanel`, `itemsPanel` — прежние панели узоров, моделей и предметов (в теле своих строк).
 */
export default function BuildingLayersV1({
  place,
  project,
  open,
  onOpenChange,
  nav,
  onTool,
  onPartPage,
  onSideId,
  onBillboardId,
  onSignId,
  onTextPage,
  onSwitch = null,
  commit,
  onBuilding,
  onPart,
  onSide,
  onBillboard,
  onTitle,
  onSign,
  onSignPlace,
  onStandard,
  onPreset,
  onNotice,
  placing = null,
  onPlacing = () => {},
  emblems = null,
  onResetEmblem = null,
  stampPanel = null,
  modelsPanel = null,
  itemsPanel = null,
  itemsCount = 0,
  sceneAsset = null,
  onWallPlace = null,
  onWallRemove = null,
}) {
  useTr();
  const layout = useMemo(() => buildingLayout(place), [place]);
  const counts = useMemo(
    () => partCounts(place, sceneAsset),
    [place, sceneAsset],
  );

  /*
   * Строка и инструмент — одно: щелчок по детали в кадре (счёт `aim` растёт) и смена инструмента не из списка (вещь или своя модель
   * щелчком в кадре, первый показ) раскрывают строку взятого. Свернуть строку можно — инструмент остаётся.
   */
  const derived = rowOfState(layout, nav);
  const now = useRef({ open, derived });
  now.current = { open, derived };
  const toolKey = toolKeyOf(nav.tool, nav.textPage);
  const aimCount = nav.aim?.count || 0;
  useEffect(() => {
    if (toolKeyOfRow(now.current.open) === toolKey) return;
    /* Инструмента без своей строки в V1 нет («Шаблоны» — галерея «Всё сразу», щиты у здания без щитов): берём «Здание». */
    if (now.current.derived === "all" && toolKey !== "building")
      onTool("building");
    onOpenChange(now.current.derived);
  }, [toolKey, onOpenChange, onTool]);
  useEffect(() => {
    if (aimCount) onOpenChange(now.current.derived);
  }, [aimCount, onOpenChange]);

  /* Раскрыть строку — взять её прежний инструмент (и раздел: часть, сторону, щит, табличку). */
  const go = (row) => {
    if (row === "all") {
      onTool("building");
      onSwitch?.("building");
    } else if (row.startsWith("part:")) {
      onTool("building");
      onPartPage(row.slice(5));
    } else if (row === "walls-pictures") onTool("building");
    else if (row.startsWith("side:")) {
      onTool("sides");
      onSideId(row.slice(5));
      onSwitch?.("sides");
    } else if (row.startsWith("board:")) {
      onTool("billboards");
      onBillboardId(row.slice(6));
      onSwitch?.("billboards");
    } else if (row.startsWith("sign:")) {
      onTool("signs");
      onSignId(row.slice(5));
    } else if (row === "title" || row.startsWith("letters:")) {
      onTool("text");
      onTextPage("title");
    } else if (row === "texts") onTool("text");
    else if (row === "emblems") onTool("emblem");
    else onTool(row);
  };
  const openRow = (row) => {
    go(row);
    onOpenChange(row);
  };
  const onLayers = (next) => {
    if (next) go(next);
    onOpenChange(next);
  };

  const building = project.building;
  const partChanged = (id) =>
    (project.parts[id]?.mode || "") !== (layout.initial.parts[id]?.mode || "");
  const walls = project.walls || [];
  const emblemsOf = (kind) =>
    (project.emblems || []).some((item) => item.kind === kind);
  const itemsChanged = Boolean(
    project.removed?.length || project.items?.length,
  );
  const changed = [
    building.mode !== "standard",
    ...layout.parts.map(partChanged),
    ...layout.sides.map((side) => sideChanged(project.sides[side.id])),
    ...layout.boards.map(
      (board) =>
        project.billboards[board.id]?.mode === "image" &&
        Boolean(project.billboards[board.id].image?.asset),
    ),
    layout.titleOwn || layout.titleHide ? textChanged(project.title) : false,
    ...layout.letters.map((sign) => textChanged(project.signs[sign.id])),
    ...layout.signs.map((entry) => textChanged(project.signs[entry.id])),
    Object.keys(project.signPlaces || {}).length > 0,
    walls.length > 0,
    emblemsOf("image"),
    emblemsOf("text"),
    itemsChanged,
  ].filter(Boolean).length;

  /* «⋯» надписи и таблички — вещь игры: «Скрыть» убирает буквы (прежний режим «Убрать»), «Показать» — как в игре. */
  const textRow = (rowId, title, defaults, settings, apply) => {
    const hidden = settings?.mode === "hidden";
    return {
      title,
      meta: textMeta(settings, defaults),
      tooltip: `${title} — ${textMetaText(settings, defaults)}`,
      changed: textChanged(settings),
      state: hidden ? "hidden" : null,
      swatch: settings?.mode === "text" ? settings.colour : null,
      menu: {
        onColor: () => openRow(rowId),
        onReset:
          settings?.mode === "text"
            ? () => apply({ mode: "standard" })
            : undefined,
        stock: true,
        hidden,
        onHide: () => apply({ mode: "hidden" }),
        onShow: () => apply({ mode: "standard" }),
      },
    };
  };

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onLayers}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed ? onStandard : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={`${tr("Всё здание одним цветом")} · ${tr("Готовый вид")} · ${tr("Баннер")}`}
        applied={building.mode !== "standard"}
      >
        <AllAtOnceV1
          place={place}
          layout={layout}
          project={project}
          commit={commit}
          onBuilding={onBuilding}
          onSide={onSide}
          onPreset={onPreset}
          onNotice={onNotice}
          onWallPlace={onWallPlace}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Части здания")}>
        {layout.parts.map((id) => {
          const title = tr(partLabel(id));
          const settings = project.parts[id];
          const Icon = PART_ICONS[id] || Buildings;
          const count = counts.get(id) || 0;
          const back = layout.initial.parts[id]?.mode || "standard";
          return (
            <V1Row
              key={id}
              id={`part:${id}`}
              title={title}
              meta={finishText(settings)}
              thumb={<Icon aria-hidden="true" />}
              count={count > 1 ? count : null}
              swatch={
                settings?.mode === "colour" ? settings.look?.colour : null
              }
              changed={partChanged(id)}
              menu={{
                onColor: () => openRow(`part:${id}`),
                onReset: partChanged(id)
                  ? () =>
                      onPart(
                        id,
                        { mode: back },
                        `${title}: ${back === "building" ? tr("Как у всего здания") : tr("Как в игре")}`,
                      )
                  : undefined,
              }}
            >
              <FinishV1
                place={place}
                id={id}
                title={title}
                settings={settings}
                project={project}
                inherit={layout.follows.includes(id)}
                onChange={(patch, step) => onPart(id, patch, step)}
                onNotice={onNotice}
                onWallPlace={onWallPlace}
              />
            </V1Row>
          );
        })}
      </V1Group>
      {layout.sides.length ? (
        <V1Group title={tr("Стороны")}>
          {layout.sides.map((side) => {
            const item = project.sides[side.id];
            const id = `side:${side.id}`;
            return (
              <V1Row
                key={side.id}
                id={id}
                title={tr(side.label)}
                meta={sideText(item)}
                thumb={
                  item.mode === "banner" && item.image?.asset ? (
                    <AssetPicture asset={item.image.asset} />
                  ) : (
                    <Square aria-hidden="true" />
                  )
                }
                swatch={item.mode === "colour" ? item.look?.colour : null}
                changed={sideChanged(item)}
                menu={{
                  onColor: () => openRow(id),
                  onReset:
                    item.mode !== "standard"
                      ? () =>
                          onSide(
                            side.id,
                            { mode: "standard" },
                            `${side.label}: как в игре`,
                          )
                      : undefined,
                }}
              >
                <SideV1
                  place={place}
                  side={side}
                  project={project}
                  onSide={onSide}
                  onNotice={onNotice}
                />
              </V1Row>
            );
          })}
        </V1Group>
      ) : null}
      {layout.titleOwn ||
      layout.titleHide ||
      layout.letters.length ||
      layout.signs.length ? (
        <V1Group title={tr("Надписи и таблички")}>
          {layout.titleHide
            ? (() => {
                const row = textRow(
                  "title",
                  tr(layout.titleHide.label),
                  layout.titleHide.text || "",
                  project.title,
                  (patch) => onTitle(patch, "Надпись: режим"),
                );
                return (
                  <V1Row
                    id="title"
                    thumb={<TextAa aria-hidden="true" />}
                    {...row}
                    menu={{ ...row.menu, onColor: undefined }}
                  />
                );
              })()
            : null}
          {layout.titleOwn ? (
            <V1Row
              id="title"
              thumb={<TextAa aria-hidden="true" />}
              {...textRow(
                "title",
                tr(layout.titleOwn.label || "Название здания"),
                layout.titleOwn.text || "",
                project.title,
                (patch) => onTitle(patch, "Надпись: режим"),
              )}
            >
              <TextV1
                settings={project.title}
                title={tr("Надпись")}
                lines={layout.titleOwn.lines || 1}
                defaults={layout.titleOwn.text || ""}
                opaque={layout.titleOwn.kind === "cover"}
                plate={
                  layout.titleOwn.kind === "plate"
                    ? {
                        placing: placing === "title",
                        onPlacing: (on) => onPlacing(on ? "title" : null),
                      }
                    : null
                }
                onChange={onTitle}
              />
            </V1Row>
          ) : null}
          {layout.letters.map((sign) => {
            const id = `letters:${sign.id}`;
            const settings = project.signs[sign.id];
            return (
              <V1Row
                key={id}
                id={id}
                thumb={<TextAa aria-hidden="true" />}
                {...textRow(
                  id,
                  tr(sign.label),
                  sign.text || "",
                  settings,
                  (patch) => onSign(sign.id, patch, `${sign.label}: режим`),
                )}
              >
                <TextV1
                  settings={settings}
                  title={sign.label}
                  lines={sign.lines || 1}
                  defaults={sign.text || ""}
                  onChange={(patch, step) => onSign(sign.id, patch, step)}
                />
              </V1Row>
            );
          })}
          {layout.signs.map((entry) => {
            const id = `sign:${entry.id}`;
            const settings = project.signs[entry.id];
            return (
              <V1Row
                key={id}
                id={id}
                thumb={<TextT aria-hidden="true" />}
                count={entry.places > 1 ? entry.places : null}
                {...textRow(
                  id,
                  tr(entry.label),
                  entry.defaults,
                  settings,
                  (patch) => onSign(entry.id, patch, `${entry.label}: режим`),
                )}
              >
                <TextV1
                  settings={settings}
                  title={entry.label}
                  lines={entry.lines}
                  defaults={entry.defaults}
                  opaque={entry.opaque}
                  onChange={(patch, step) => onSign(entry.id, patch, step)}
                />
                {entry.target && entry.target.places.length > 1 ? (
                  <SignPlacesV1
                    key={entry.id}
                    place={place}
                    target={entry.target}
                    project={project}
                    opaque={entry.opaque}
                    lines={entry.lines}
                    defaults={entry.defaults}
                    onSignPlace={onSignPlace}
                  />
                ) : null}
              </V1Row>
            );
          })}
        </V1Group>
      ) : null}
      {layout.boards.length ? (
        <V1Group title={tr("Щиты")}>
          {layout.boards.map((board) => {
            const item = project.billboards[board.id];
            const photo =
              item?.mode === "image" && item.image?.asset ? item.image : null;
            const id = `board:${board.id}`;
            return (
              <V1Row
                key={board.id}
                id={id}
                title={tr(board.label)}
                meta={photo ? photo.name || tr("Своё фото") : tr("Как в игре")}
                thumb={
                  photo ? (
                    <AssetPicture asset={photo.asset} />
                  ) : (
                    <ImageSquare aria-hidden="true" />
                  )
                }
                changed={Boolean(photo)}
                menu={{
                  onReset:
                    item?.mode !== "standard"
                      ? () =>
                          onBillboard(
                            board.id,
                            { mode: "standard" },
                            `${board.label}: как в игре`,
                          )
                      : undefined,
                }}
              >
                <BillboardV1
                  place={place}
                  board={board}
                  boards={layout.boards}
                  project={project}
                  onBillboard={onBillboard}
                  onNotice={onNotice}
                />
              </V1Row>
            );
          })}
        </V1Group>
      ) : null}
      <V1Group title={tr("Рисунки")}>
        {walls.length ? (
          <V1Row
            id="walls-pictures"
            title={tr("Картинки на стенах")}
            thumb={<Images aria-hidden="true" />}
            count={walls.length > 1 ? walls.length : null}
            changed
            menu={{
              onReset: () =>
                commit(
                  (now) => ({ ...now, walls: [] }),
                  "Картинки со стен сняты",
                ),
            }}
          >
            <ListGroup label={tr("Картинки на стенах")}>
              {walls.map((wall) => (
                <WallRow
                  key={wall.id}
                  wall={wall}
                  onRemove={() => onWallRemove?.(wall.id)}
                />
              ))}
            </ListGroup>
          </V1Row>
        ) : null}
        {emblems ? (
          <V1HelpRow
            id="emblems"
            title={tr("Эмблемы")}
            thumb={<Sticker aria-hidden="true" />}
            changed={emblemsOf("image")}
          >
            <EmblemSection
              edit={emblems}
              kind="image"
              sizeRange={BUILDING_LOGO_SIZE}
              resetLabel={tr("На фасад")}
              onReset={onResetEmblem}
              intro={tr(
                "Свои картинки — сколько нужно (до восьми): логотип магазина, семьи, вывеска. Загрузите PNG с прозрачным фоном — рекомендуемый размер 1024×1024 px (широкая — 1024×512): крупнее лист плашки в игре не бывает.",
              )}
              note={tr(
                "Вблизи эмблема или надпись — плашка на стене, издалека её картинка нарисована в листах дальних моделей здания: она не пропадает и не прыгает.",
              )}
              onNotice={onNotice}
            />
          </V1HelpRow>
        ) : null}
        {emblems ? (
          <V1HelpRow
            id="texts"
            title={tr("Свои надписи")}
            thumb={<TextT aria-hidden="true" />}
            changed={emblemsOf("text")}
          >
            <EmblemSection
              edit={emblems}
              kind="text"
              sizeRange={BUILDING_LOGO_SIZE}
              resetLabel={tr("На фасад")}
              onReset={onResetEmblem}
              intro={tr(
                "Надписи — сколько нужно (до восьми), каждая со своими словами, шрифтом (можно свой файл шрифта), высотой букв, цветом и прозрачностью. Каждую можно поставить на любую стену здания — щелчком в кадре, и в полёте тоже.",
              )}
              note={tr(
                "Вблизи эмблема или надпись — плашка на стене, издалека её картинка нарисована в листах дальних моделей здания: она не пропадает и не прыгает.",
              )}
              onNotice={onNotice}
            />
          </V1HelpRow>
        ) : null}
        {stampPanel ? (
          <V1HelpRow
            id="patterns"
            title={tr("Узоры")}
            thumb={<Shapes aria-hidden="true" />}
          >
            {stampPanel}
          </V1HelpRow>
        ) : null}
      </V1Group>
      <V1Group title={tr("Модели")}>
        {modelsPanel ? (
          <V1HelpRow
            id="models"
            title={tr("Свои модели")}
            thumb={<Cube aria-hidden="true" />}
          >
            {modelsPanel}
          </V1HelpRow>
        ) : null}
        {itemsPanel ? (
          <V1HelpRow
            id="items"
            title={tr("Предметы")}
            thumb={<CursorClick aria-hidden="true" />}
            count={itemsCount > 1 ? itemsCount : null}
            changed={itemsChanged}
            menu={{
              onReset: itemsChanged
                ? () =>
                    commit(
                      (now) => ({ ...now, removed: [], items: [] }),
                      "Предметы как в игре",
                    )
                : undefined,
            }}
          >
            {itemsPanel}
          </V1HelpRow>
        ) : null}
      </V1Group>
    </V1Layers>
  );
}
