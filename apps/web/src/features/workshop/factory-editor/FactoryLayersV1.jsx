/*
 * Завод в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/factory/V1*.png`). Прежняя панель (`FactoryInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `FactoryStudio`.
 *
 * Слои: «Всё сразу» (весь завод одним цветом, готовые виды завода снимками), ниже по отдельности — «Корпуса» (все корпуса, шесть
 * частей, граффити), «Земля», «Контейнеры и реквизит», «Рисунки и модели» (узоры, эмблемы, надписи, свои модели, предметы).
 * Строка раскрывается вниз, настройки — под ней; раскрытая строка — это прежний инструмент (`tool`, часть корпуса — `part`),
 * поэтому кадр, эмблемы в руке, узоры и свои модели работают как раньше.
 *
 * Тяжёлого при каждой отрисовке нет: голова строки — слово и миниатюра из настроек, без нормализации работы; готовые виды
 * сверяются с работой только в раскрытом «Всё сразу» и на устоявшейся работе.
 */

import { useMemo } from "react";
import {
  FACTORY_DECAL,
  FACTORY_EMBLEM_SIZE,
  FACTORY_GROUPS,
  FACTORY_INVENTORY,
  FACTORY_LABELS,
  FACTORY_LABEL_TITLES,
  FACTORY_PARTS,
  FACTORY_PRESETS,
  applyFactoryPreset,
  createFactoryStartProject,
  factoryPartOf,
  findFactoryPreset,
  matchingFactoryPreset,
} from "@modovik/climb-contract/recolor/factory";
import { finishSignature } from "@modovik/climb-contract/recolor/finish";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import {
  Buildings,
  CursorClick,
  Cube,
  Door,
  Factory,
  House,
  Mountains,
  Package,
  Shapes,
  SquaresFour,
  Stack,
  Sticker,
  TextT,
  Wall,
  Wrench,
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
import useSettledValue from "../../../hooks/useSettledValue.js";
import EmblemSection from "../emblem/EmblemSection.jsx";
import FinishLayerV1, { finishRowLook } from "./FinishLayerV1.jsx";
import { V1EyeField, V1HelpRow } from "../v1-world/row-parts-v1.jsx";
import { FactoryArt } from "./FactoryPresets.jsx";
import {
  FACTORY_GROUP_HINTS,
  FACTORY_PART_MODE_OPTIONS,
  FACTORY_SWATCHES,
  factoryModeOptions,
} from "./factory-text.js";
import { tr, useTr } from "../../../locales/ui.js";

/* Значки строк: своего снимка у группы нет — знак того, что красится. */
const GROUP_ICONS = Object.freeze({
  buildings: Buildings,
  ground: Mountains,
  containers: Package,
  props: Stack,
});
const PART_ICONS = Object.freeze({
  walls: Wall,
  roofs: House,
  concrete: SquaresFour,
  metal: Wrench,
  machinery: Factory,
  details: Door,
});
const icon = (Icon) => <Icon aria-hidden="true" />;

/* Подсказки режимов части — те же, что у прежней страницы части (`FactoryInspector`). */
const PART_HINTS = Object.freeze({
  ...FACTORY_GROUP_HINTS.buildings,
  buildings: "Часть берёт облик всего корпуса.",
  colour: "Только эта часть — своим цветом.",
  rainbow: "Каждый лист части — свой цвет радуги.",
});
const PART_INHERIT = Object.freeze({
  mode: "buildings",
  label: "Как у всего корпуса",
});
const GROUP_INHERIT = Object.freeze({
  mode: "buildings",
  label: "Как у корпусов",
});
const LOOK_TOOLS = Object.freeze(FACTORY_GROUPS.map((group) => group.id));

/** Строка, что раскрыта при инструменте `tool` и части `part` (`""` — весь корпус). */
export const factoryV1Row = (tool, part) =>
  tool === "templates"
    ? "all"
    : tool === "buildings" && part
      ? `part:${part}`
      : tool;

/** Инструмент и часть корпуса для строки `id`. */
export function factoryV1Target(id) {
  if (id === "all") return { tool: "templates", part: "" };
  if (id.startsWith("part:")) return { tool: "buildings", part: id.slice(5) };
  return { tool: id, part: "" };
}

/** Группа «Облика» — строка, у которой своя камера (`FactoryStage`, `shot`). */
export const factoryV1LookTool = (tool) => LOOK_TOOLS.includes(tool);

/* С чего начинается завод («Как в игре», `createFactoryStartProject`): с ним сверяются строки «изменено». Считается один раз. */
let START = null;
const start = () => {
  START ||= createFactoryStartProject();
  return START;
};

/* Что из облика видно в игре: режим, цвет у своего цвета, наклейки, отделка. Дёшево — без нормализации работы. */
const lookKey = (item) =>
  JSON.stringify(
    finishSignature(item) || {
      mode: item.mode,
      colour: item.mode === "colour" ? item.colour : null,
      labels: item.labels ?? null,
    },
  );

/* Готовые виды — снимки настоящего завода: облик каждого считается один раз. */
let PRESET_LOOKS = null;
const presetLook = (id) => {
  PRESET_LOOKS ||= new Map(
    FACTORY_PRESETS.map((preset) => [
      preset.id,
      applyFactoryPreset({}, preset.id),
    ]),
  );
  return PRESET_LOOKS.get(id);
};
const presetTitle = (preset) =>
  preset.id === "standard"
    ? tr("Как в игре")
    : preset.id === "mod"
      ? tr("Серый мода")
      : tr(preset.label);

/* Цвет, которым покрашен весь завод, или `null`. */
function oneColourOf(project) {
  const colour = project.buildings.colour;
  const same = FACTORY_GROUPS.every(
    (group) =>
      project[group.id].mode === "colour" &&
      project[group.id].colour === colour,
  );
  const whole = FACTORY_PARTS.every(
    (part) => project.parts[part.id].mode === "buildings",
  );
  return same && whole ? colour : null;
}

/* Тело «Всё сразу»: живёт, только пока карточка раскрыта — готовые виды сверяются с работой здесь, а не при каждой отрисовке. */
function FactoryAll({ project, oneColour, onOneColour, onPreset }) {
  useTr();
  const settled = useSettledValue(project);
  const current = useMemo(() => matchingFactoryPreset(settled), [settled]);
  return (
    <>
      <V1Field label={tr("Весь завод одним цветом")}>
        <ColorSwatches
          label={tr("Весь завод одним цветом")}
          colours={FACTORY_SWATCHES}
          value={oneColour}
          onChange={(colour) => colour && onOneColour(colour)}
        />
      </V1Field>
      <V1Gallery
        label={tr("Готовые виды завода")}
        size="lg"
        items={FACTORY_PRESETS.map((preset) => ({
          id: preset.id,
          label: presetTitle(preset),
          title: tr(preset.description),
          image: <FactoryArt project={presetLook(preset.id)} />,
        }))}
        value={current}
        onChange={(id) => {
          const preset = findFactoryPreset(id);
          if (preset) onPreset(preset);
        }}
      />
    </>
  );
}

const studioOf = (id, title, match, path) => ({
  id,
  title: `${tr("Завод")} · ${title}`,
  scene: FACTORY_INVENTORY.scene.url,
  match,
  path,
  frameKey: "factory",
});

/**
 * Слои завода.
 * - `project` — работа; `openId` / `onOpen(id | null)` — раскрытая строка (её держит студия: строка — это инструмент).
 * - `onGroup(группа, поля, шаг)`, `onPart(часть, поля, шаг)`, `onGraffiti(видны)`, `onPreset(вид)`, `onOneColour(цвет)`, `onStock` —
 *   правки работы, те же, что у прежней панели.
 * - `emblems` — список эмблем и надписей (`useEmblemEditor`); `patterns`, `models`, `items` — готовые панели узоров, своих моделей и
 *   предметов (прежние, раскрываются в своей строке).
 */
export default function FactoryLayersV1({
  project,
  openId,
  onOpen,
  onGroup,
  onPart,
  onGraffiti,
  onPreset,
  onOneColour,
  onStock = null,
  emblems = null,
  patterns = null,
  models = null,
  items = null,
  onNotice = null,
}) {
  useTr();
  const base = start();
  const groupChanged = Object.fromEntries(
    FACTORY_GROUPS.map((group) => [
      group.id,
      lookKey(project[group.id]) !== lookKey(base[group.id]),
    ]),
  );
  const partChanged = Object.fromEntries(
    FACTORY_PARTS.map((part) => [
      part.id,
      project.parts[part.id].mode !== "buildings",
    ]),
  );
  const graffitiHidden = project.graffiti === "hidden";
  const images = project.emblems.filter((item) => item.kind !== "text").length;
  const texts = project.emblems.length - images;
  const ownModels = project.models.length;
  const itemEdits = project.items.length + project.removed.length;
  const oneColour = oneColourOf(project);
  const changed =
    Object.values(groupChanged).filter(Boolean).length +
    Object.values(partChanged).filter(Boolean).length +
    (graffitiHidden ? 1 : 0) +
    (images ? 1 : 0) +
    (texts ? 1 : 0) +
    (ownModels ? 1 : 0) +
    (itemEdits ? 1 : 0);

  const groupRow = (group, extra = null, after = null) => {
    const settings = project[group.id];
    const modes = factoryModeOptions(group);
    const inherit = group.modes.includes("buildings") ? GROUP_INHERIT : null;
    const look = finishRowLook({
      settings,
      modes,
      inherit,
      icon: icon(GROUP_ICONS[group.id]),
    });
    const title =
      group.id === "buildings" ? tr("Все корпуса") : tr(group.label);
    return (
      <V1Row
        key={group.id}
        id={group.id}
        title={title}
        meta={look.meta}
        thumb={look.thumb}
        swatch={look.swatch}
        changed={groupChanged[group.id]}
        menu={{
          onColor: () => onOpen(group.id),
          onReset: groupChanged[group.id]
            ? () => onGroup(group.id, { ...base[group.id] }, "Вернуть как было")
            : undefined,
        }}
      >
        <FinishLayerV1
          label={group.label}
          settings={settings}
          modes={modes}
          swatches={FACTORY_SWATCHES}
          hints={FACTORY_GROUP_HINTS[group.id]}
          inherit={inherit}
          studio={studioOf(
            `factory:group:${group.id}`,
            group.label,
            (info) => info.group === group.id,
            [group.id],
          )}
          fine={extra}
          onNotice={onNotice}
          onChange={(patch, step) => onGroup(group.id, patch, step)}
        />
        {after}
      </V1Row>
    );
  };

  const partRow = (part) => {
    const settings = project.parts[part.id];
    const id = `part:${part.id}`;
    const look = finishRowLook({
      settings,
      modes: FACTORY_PART_MODE_OPTIONS,
      inherit: PART_INHERIT,
      icon: icon(PART_ICONS[part.id]),
    });
    return (
      <V1Row
        key={id}
        id={id}
        title={tr(part.label)}
        meta={look.meta}
        thumb={look.thumb}
        swatch={look.swatch}
        changed={partChanged[part.id]}
        menu={{
          onColor: () => onOpen(id),
          onReset: partChanged[part.id]
            ? () => onPart(part.id, { mode: "buildings" }, "Вернуть как было")
            : undefined,
        }}
      >
        <FinishLayerV1
          label={part.label}
          settings={settings}
          modes={FACTORY_PART_MODE_OPTIONS}
          swatches={FACTORY_SWATCHES}
          hints={PART_HINTS}
          inherit={PART_INHERIT}
          studio={studioOf(
            `factory:part:${part.id}`,
            part.label,
            (info) =>
              info.group === "buildings" &&
              factoryPartOf(info.texture) === part.id,
            ["parts", part.id],
          )}
          onNotice={onNotice}
          onChange={(patch, step) => onPart(part.id, patch, step)}
        />
      </V1Row>
    );
  };

  const containers = FACTORY_GROUPS.find((group) => group.id === "containers");
  const labelsShown =
    project.containers.mode !== "mod" && project.containers.mode !== "standard";
  const emblemSection = (kind) =>
    emblems ? (
      <EmblemSection
        edit={emblems}
        kind={kind}
        sizeRange={FACTORY_EMBLEM_SIZE}
        resetLabel={tr("На главную стену")}
        onReset={() =>
          emblems.patch(
            {
              point: [...FACTORY_DECAL.point],
              normal: [...FACTORY_DECAL.normal],
              angle: 0,
            },
            "Эмблема: на главную стену",
          )
        }
        intro={
          kind === "text"
            ? tr(
                "Надписи — сколько нужно, каждая со своими словами, шрифтом (можно свой файл шрифта), высотой, цветом и прозрачностью. Любую можно поставить на стену, крышу, контейнер или землю завода: в игре она встанет плашкой на то же место.",
              )
            : tr(
                "Картинки (PNG, JPEG, WebP, BMP, GIF, AVIF) — сколько нужно, каждая со своим местом, размером и поворотом. Любую можно поставить на стену, крышу, контейнер или землю завода: в игре она встанет плашкой на то же место.",
              )
        }
        note={
          kind === "text"
            ? tr("Надписи едут в код для друга словами.")
            : tr(
                "Картинки остаются на этом компьютере: в код для друга они не едут.",
              )
        }
        onNotice={onNotice}
      />
    ) : null;

  return (
    <V1Layers
      title={tr("Слои")}
      open={openId}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={onStock && changed ? onStock : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Весь завод одним цветом")}
        applied={Boolean(oneColour)}
      >
        <FactoryAll
          project={project}
          oneColour={oneColour}
          onOneColour={onOneColour}
          onPreset={onPreset}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Корпуса")}>
        {/* Граффити — только «показать / скрыть»: глазом у заголовка части в «Все корпуса» (там же, где их берёт щелчок в
            кадре), а не отдельной строкой без тела (замечание владельца к альфе 154, п. 8). */}
        {groupRow(
          FACTORY_GROUPS[0],
          null,
          <V1EyeField
            label={tr("Граффити на стенах")}
            visible={!graffitiHidden}
            onVisibleChange={onGraffiti}
            note={tr("Теги на стенах. Вывески остаются.")}
          />,
        )}
        {FACTORY_PARTS.map(partRow)}
      </V1Group>
      <V1Group title={tr("Земля")}>
        {groupRow(FACTORY_GROUPS.find((group) => group.id === "ground"))}
      </V1Group>
      <V1Group title={tr("Контейнеры и реквизит")}>
        {groupRow(
          containers,
          labelsShown ? (
            <V1Field key="labels" wide>
              <SegmentedControl
                label={tr("Наклейки")}
                size="sm"
                value={project.containers.labels}
                options={FACTORY_LABELS.map((value) => ({
                  value,
                  label: tr(FACTORY_LABEL_TITLES[value]),
                }))}
                onChange={(labels) =>
                  onGroup("containers", { labels }, "Контейнеры: наклейки")
                }
              />
            </V1Field>
          ) : null,
        )}
        {groupRow(FACTORY_GROUPS.find((group) => group.id === "props"))}
      </V1Group>
      <V1Group title={tr("Рисунки и модели")}>
        {patterns ? (
          <V1HelpRow
            id="patterns"
            title={tr("Узоры")}
            meta={tr("Узор щелчком по части модели")}
            thumb={icon(Shapes)}
          >
            {patterns}
          </V1HelpRow>
        ) : null}
        {emblems ? (
          <V1HelpRow
            id="emblem"
            title={tr("Эмблемы")}
            count={images || null}
            thumb={icon(Sticker)}
            changed={images > 0}
          >
            {emblemSection("image")}
          </V1HelpRow>
        ) : null}
        {emblems ? (
          <V1HelpRow
            id="text"
            title={tr("Надписи")}
            count={texts || null}
            thumb={icon(TextT)}
            changed={texts > 0}
          >
            {emblemSection("text")}
          </V1HelpRow>
        ) : null}
        {models ? (
          <V1HelpRow
            id="models"
            title={tr("Свои модели")}
            count={ownModels || null}
            thumb={icon(Cube)}
            changed={ownModels > 0}
          >
            {models}
          </V1HelpRow>
        ) : null}
        {items ? (
          <V1HelpRow
            id="items"
            title={tr("Предметы")}
            count={itemEdits || null}
            meta={itemEdits ? null : tr("Как в игре")}
            thumb={icon(CursorClick)}
            changed={itemEdits > 0}
          >
            {items}
          </V1HelpRow>
        ) : null}
      </V1Group>
    </V1Layers>
  );
}
