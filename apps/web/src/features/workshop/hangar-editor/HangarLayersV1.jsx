/*
 * Ангар в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/hangar/V1*.png`). Прежняя панель (`HangarInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `HangarStudio`.
 *
 * Слои: «Всё сразу» (весь ангар одним видом — готовые ангары снимками, стены, потолок и пол одним цветом, все конструкции одним
 * цветом), ниже по отдельности — «Снаружи» (стены, ржавчина), «Внутри» (стены, потолок, пол, разметка, дом у торца), «Конструкции»
 * (галерея, фермы, кран, вентиляция, связи, трубы), «Свет» (лампы), «Рисунки и модели». Железяки нутра и разметка — штатные вещи игры:
 * у них «⋯ → Скрыть», выключателей на строках нет. Вид снаружи / внутри — переключатель в шапке окна (`EditorShell`, `scene`).
 *
 * Тяжёлого при каждой отрисовке нет: головы строк — слова и миниатюры из настроек, без нормализации работы; готовые ангары сверяются
 * с работой только в раскрытом «Всё сразу» и на устоявшейся работе.
 */

import { useMemo } from "react";
import {
  HANGAR_DECAL,
  HANGAR_EMBLEM_SIZE,
  HANGAR_INVENTORY,
  HANGAR_PRESETS,
  HANGAR_SHEETS,
  applyHangarPreset,
  createHangarProject,
  findHangarPreset,
  matchingHangarPreset,
} from "@modovik/climb-contract/recolor/hangar";
import {
  HANGAR_HOUSE_COLOURS,
  hangarHouseSurfaces,
} from "@modovik/climb-contract/recolor/hangar-house";
import {
  HANGAR_LIGHT_INTENSITY,
  HANGAR_LIGHT_SWATCHES,
} from "@modovik/climb-contract/recolor/hangar-lights";
import { hangarPaintAvailable } from "@modovik/climb-contract/recolor/hangar-paint";
import { finishSignature } from "@modovik/climb-contract/recolor/finish";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  Door,
  Drop,
  EyeSlash,
  GridFour,
  House,
  Ladder,
  Lightbulb,
  Moon,
  Shapes,
  Square,
  Sticker,
  TextT,
  Cube,
  Selection,
  Wind,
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
import useSettledValue from "../../../hooks/useSettledValue.js";
import EmblemSection from "../emblem/EmblemSection.jsx";
import FinishLayerV1, {
  finishRowLook,
} from "../factory-editor/FinishLayerV1.jsx";
import { HangarArt } from "./HangarPresets.jsx";
import {
  HANGAR_HOUSE_ROOF_SWATCHES,
  HANGAR_HOUSE_WALLS_SWATCHES,
  HANGAR_HOUSE_WINDOWS_SWATCHES,
} from "./hangar-house-look.js";
import {
  HANGAR_PIPES_SWATCHES,
  HANGAR_STRUCTURE_SWATCHES,
} from "./hangar-paint-look.js";
import {
  HANGAR_LAMP_PATCHES,
  HANGAR_RUST_SWATCHES,
  HANGAR_SWATCHES,
  hangarCeilingOptions,
  hangarFloorOptions,
  hangarLampState,
  hangarSideOptions,
  percentText,
} from "./hangar-text.js";
import { tr, useTr } from "../../../locales/ui.js";

const icon = (Icon) => <Icon aria-hidden="true" />;

/* Железяки нутра в порядке эталона: галерея, фермы, кран и вентиляция (висят на фермах), связи, трубы. */
const STRUCTURE_ROWS = Object.freeze([
  {
    id: "gallery",
    title: "Галерея и лестницы",
    hint: "Галерея и две лестницы",
    step: "Галерея",
    Icon: Ladder,
  },
  {
    id: "trusses",
    title: "Фермы под крышей",
    hint: "Балки под крышей. На них висят кран и вентиляция: без ферм их нет.",
    step: "Фермы",
    Icon: GridFour,
  },
  {
    id: "crane",
    title: "Мостовой кран",
    hint: "Мостовой кран под фермами",
    step: "Кран",
    Icon: Wrench,
    onTrusses: true,
  },
  {
    id: "vents",
    title: "Вентиляция",
    hint: "Короба вентиляции под крышей",
    step: "Вентиляция",
    Icon: Wind,
    onTrusses: true,
  },
  {
    id: "bracing",
    title: "Связи на стенах",
    hint: "Косые связи между колоннами",
    step: "Связи",
    Icon: Square,
  },
  {
    id: "pipes",
    title: "Трубы на стенах",
    hint: "Синие трубы вдоль стен",
    step: "Трубы",
    Icon: Drop,
  },
]);
const STRUCTURE_IDS = Object.freeze([
  ...STRUCTURE_ROWS.map((row) => row.id),
  "lamps",
]);
const LAMP_STEPS = Object.freeze({
  on: "Лампы: включить",
  off: "Лампы: выключить",
  removed: "Лампы: убрать",
});
const LAMP_ICONS = Object.freeze({
  on: Lightbulb,
  off: Moon,
  removed: EyeSlash,
});
const HOUSE_SWATCHES = Object.freeze({
  walls: HANGAR_HOUSE_WALLS_SWATCHES,
  windows: HANGAR_HOUSE_WINDOWS_SWATCHES,
  roof: HANGAR_HOUSE_ROOF_SWATCHES,
});
const HOUSE_TITLES = Object.freeze({
  walls: "Дом у торца: стены",
  windows: "Дом у торца: окна",
  roof: "Дом у торца: крыша",
});
const HOUSE_STEPS = Object.freeze({
  walls: "Дом: стены",
  windows: "Дом: окна",
  roof: "Дом: крыша",
});

/* Подписи режимов отделки у стен ангара — те же, что у прежней панели. */
const wallHints = () => ({
  standard: "Штатный лист ангара из вашей GTA V — как в игре.",
  pattern:
    "Узор ложится на лист стены и повторяется вместе с ним; масштаб — сколько раз на лист. Тени и швы листа остаются.",
  image:
    "Картинка ложится на лист стены и повторяется вместе с ним — по всем стенам этого листа.",
  gradient: "Градиент ложится на лист стены и повторяется вместе с ним.",
});

/* «Студия» поверхности ангара (как у прежней панели): основа — первый лист этой поверхности из игры игрока. */
function hangarStudio(surface, title, sheet = "") {
  const texture =
    sheet ||
    Object.keys(HANGAR_SHEETS).find(
      (name) => HANGAR_SHEETS[name].surface === surface,
    );
  return {
    id: `hangar:${surface}`,
    title: `${tr("Ангар")} · ${title}`,
    path: [surface],
    ...(texture
      ? { baseSheet: { scene: HANGAR_INVENTORY.scene.url, texture } }
      : {}),
  };
}

/** Что делать студии по строке `id`: инструмент прежней колонки, куда вести камеру и что светить в кадре (`element`). */
export function hangarV1Target(id) {
  if (!id) return null;
  if (id === "all") return { tool: "templates" };
  if (id === "outside") return { tool: "outside", camera: "outside" };
  if (id === "rust") return { tool: "outside" };
  if (id === "inside" || id === "floor" || id === "markings")
    return { tool: "inside", camera: "inside" };
  if (id === "ceiling") return { tool: "inside", camera: "ceiling" };
  if (id.startsWith("house:"))
    return { tool: "inside", camera: "house", element: "house" };
  if (id === "pipes")
    return { tool: "structure", camera: "pipes", element: "pipes" };
  if (STRUCTURE_IDS.includes(id))
    return { tool: "structure", camera: "structure", element: id };
  return { tool: id };
}

/** Строка прежнего инструмента (раскрыта при входе в мастерскую). */
export const hangarV1RowOfTool = (tool) =>
  tool === "templates"
    ? "all"
    : tool === "structure"
      ? "trusses"
      : tool || "outside";

/** Строка детали, по которой щёлкнули в кадре (`hangarAimTarget`: `{ tool, element, roof }`). */
export function hangarV1RowOfTarget(target) {
  if (!target) return null;
  if (target.tool === "structure") return target.element || "trusses";
  if (target.element === "house")
    return target.roof ? "house:roof" : "house:walls";
  if (["rust", "ceiling", "floor", "markings"].includes(target.element))
    return target.element;
  return target.tool;
}

/* С чего начинается ангар (`createHangarProject`, «Как в игре»): с ним сверяются строки «изменено». Считается один раз. */
let START = null;
const start = () => {
  START ||= createHangarProject();
  return START;
};

/* Что из облика стены видно в игре — дёшево, без нормализации работы. */
const lookKey = (item) =>
  JSON.stringify(
    finishSignature(item) || {
      mode: item.mode,
      colour: item.mode === "colour" ? item.colour : null,
      brightness: item.mode === "colour" ? item.brightness : null,
    },
  );

/* Готовые ангары — снимки настоящего ангара: облик каждого считается один раз. */
let PRESET_LOOKS = null;
const presetLook = (id) => {
  PRESET_LOOKS ||= new Map(
    HANGAR_PRESETS.map((preset) => [
      preset.id,
      applyHangarPreset({}, preset.id),
    ]),
  );
  return PRESET_LOOKS.get(id);
};

/* Цвет, которым покрашены стены, потолок и пол, или `null`. */
function oneColourOf(project) {
  const { outside, inside, ceiling, floor } = project;
  const same =
    outside.mode === "colour" &&
    inside.mode === "colour" &&
    outside.colour === inside.colour;
  return same && ceiling.mode === "inside" && floor.mode === "inside"
    ? outside.colour
    : null;
}

/* Тело «Всё сразу»: живёт, только пока карточка раскрыта — готовые ангары сверяются с работой здесь. */
function HangarAll({ project, oneColour, onOneColour, onPreset, onStructure }) {
  useTr();
  const settled = useSettledValue(project);
  const current = useMemo(() => matchingHangarPreset(settled), [settled]);
  const paint = project.structurePaint;
  return (
    <>
      <V1Gallery
        label={tr("Весь ангар одним видом")}
        size="lg"
        items={HANGAR_PRESETS.map((preset) => ({
          id: preset.id,
          label: preset.id === "standard" ? tr("Как в игре") : tr(preset.label),
          title: tr(preset.description),
          image: <HangarArt project={presetLook(preset.id)} />,
        }))}
        value={current}
        onChange={(id) => {
          const preset = findHangarPreset(id);
          if (preset) onPreset(preset);
        }}
      />
      <V1Field label={tr("Стены, потолок и пол одним цветом")}>
        <ColorSwatches
          label={tr("Стены, потолок и пол одним цветом")}
          colours={HANGAR_SWATCHES}
          value={oneColour}
          onChange={(colour) => colour && onOneColour(colour)}
        />
      </V1Field>
      {hangarPaintAvailable("structure") ? (
        <V1Field label={tr("Все конструкции одним цветом")}>
          <ColorSwatches
            label={tr("Цвет конструкций")}
            colours={HANGAR_STRUCTURE_SWATCHES}
            auto="Как в игре"
            value={paint.mode === "colour" ? paint.colour : null}
            onChange={(colour) =>
              onStructure(
                {
                  structurePaint: colour
                    ? { ...paint, mode: "colour", colour }
                    : { ...paint, mode: "standard" },
                },
                colour
                  ? "Цвет конструкций: цвет"
                  : "Цвет конструкций: как в игре",
              )
            }
          />
        </V1Field>
      ) : null}
    </>
  );
}

/**
 * Слои ангара.
 * - `project` — работа; `openId` / `onOpen(id | null)` — раскрытая строка: студия по ней берёт прежний инструмент и ведёт камеру.
 *   Строки без тела (разметка, железяки) нажатием тоже зовут `onOpen` — камера к ним.
 * - `onSide(сторона, поля, шаг)`, `onFloor(поля, шаг)`, `onStructure(поля, шаг)`, `onPreset(вид)`, `onOneColour(цвет)`, `onStock` —
 *   правки работы, те же, что у прежней панели.
 * - `emblems` — эмблемы и надписи (`useEmblemEditor`, `onPlacing` — «Ставить» ведёт в зал); `patterns`, `models` — прежние панели.
 */
export default function HangarLayersV1({
  project,
  openId,
  onOpen,
  onSide,
  onFloor,
  onStructure,
  onPreset,
  onOneColour,
  onStock = null,
  emblems = null,
  onPlacing = null,
  patterns = null,
  models = null,
  onNotice = null,
}) {
  useTr();
  const base = start();
  const houseSurfaces = hangarHouseSurfaces();
  const pipesPaint = hangarPaintAvailable("pipes");
  const lampState = hangarLampState(project);
  const lit = project.lampModels && project.lamps;
  const lights = project.lights;
  const rust = project.rust;
  const house = project.house;
  const oneColour = oneColourOf(project);

  const changedOf = {
    outside: lookKey(project.outside) !== lookKey(base.outside),
    inside: lookKey(project.inside) !== lookKey(base.inside),
    ceiling: lookKey(project.ceiling) !== lookKey(base.ceiling),
    floor: lookKey(project.floor) !== lookKey(base.floor),
    rust: rust.mode === "colour",
    markings: !project.markings,
    lamps: lampState !== "on" || lights.mode === "colour",
    structurePaint: project.structurePaint.mode === "colour",
    pipes: !project.pipes || project.pipesPaint.mode === "colour",
    ...Object.fromEntries(
      STRUCTURE_ROWS.filter((row) => row.id !== "pipes").map((row) => [
        row.id,
        !project[row.id],
      ]),
    ),
    ...Object.fromEntries(
      houseSurfaces.map((surface) => [
        `house:${surface}`,
        house.paint?.[surface]?.mode === "colour",
      ]),
    ),
  };
  const images = project.emblems.filter((item) => item.kind !== "text").length;
  const texts = project.emblems.length - images;
  const ownModels = project.models.length;
  const changed =
    Object.values(changedOf).filter(Boolean).length +
    (images ? 1 : 0) +
    (texts ? 1 : 0) +
    (ownModels ? 1 : 0);

  /* Отделка стены, потолка или пола: строка с галереей «Отделка», цветом и тонкой настройкой. */
  const finishRow = ({
    id,
    title,
    settings,
    modes,
    inherit = null,
    studio,
    hints,
    onChange,
    rowIcon,
    reset,
  }) => {
    const look = finishRowLook({
      settings,
      modes,
      inherit,
      icon: icon(rowIcon),
    });
    const extra =
      settings.mode === "colour" &&
      settings.brightness !== undefined &&
      settings.brightness !== 100
        ? [
            {
              value: "brightness",
              label: tr("Вернуть яркость как в игре"),
              onSelect: () =>
                onChange({ brightness: 100 }, `${title}: яркость как в игре`),
            },
          ]
        : [];
    return (
      <V1Row
        id={id}
        title={tr(title)}
        meta={look.meta}
        thumb={look.thumb}
        swatch={look.swatch}
        changed={changedOf[id]}
        menu={{
          onColor: () => onOpen(id),
          onReset: changedOf[id]
            ? () => onChange(reset, "Вернуть как было")
            : undefined,
          extra,
        }}
      >
        <FinishLayerV1
          label={title}
          settings={settings}
          modes={modes}
          swatches={HANGAR_SWATCHES}
          hints={hints}
          inherit={inherit}
          shadeLabel="Светотень листа"
          studio={studio}
          onNotice={onNotice}
          onChange={onChange}
        />
      </V1Row>
    );
  };

  /* Цвет одной вещи (ржавчина, дом, трубы): образцы с «Как в игре» первым. */
  const colourRow = ({
    id,
    title,
    tooltip,
    value,
    swatches,
    label,
    onColour,
    rowIcon,
    children = null,
  }) => (
    <V1Row
      key={id}
      id={id}
      title={tr(title)}
      meta={value ? tr("Свой цвет") : tr("Как в игре")}
      thumb={icon(rowIcon)}
      swatch={value}
      tooltip={tooltip ? tr(tooltip) : undefined}
      changed={changedOf[id]}
      menu={{
        onColor: () => onOpen(id),
        onReset: value ? () => onColour(null) : undefined,
      }}
    >
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={tr(label)}
          colours={swatches}
          auto="Как в игре"
          value={value}
          onChange={onColour}
        />
      </V1Field>
      {children}
    </V1Row>
  );

  /* Железяка нутра: штатная вещь игры — «⋯ → Скрыть / Показать»; трубы ещё красятся. */
  const structureRow = (row) => {
    const shown = project[row.id] !== false;
    const toggle = (on) =>
      onStructure(
        { [row.id]: on },
        `${row.step}: ${on ? "включить" : "убрать"}`,
      );
    const menu = {
      stock: true,
      hidden: !shown,
      onHide: () => toggle(false),
      onShow: () => toggle(true),
    };
    if (row.id === "pipes" && pipesPaint && shown) {
      const paint = project.pipesPaint;
      return (
        <V1Row
          key={row.id}
          id={row.id}
          title={tr(row.title)}
          meta={paint.mode === "colour" ? tr("Свой цвет") : tr("Как в игре")}
          thumb={icon(row.Icon)}
          swatch={paint.mode === "colour" ? paint.colour : null}
          tooltip={tr(row.hint)}
          changed={changedOf.pipes}
          menu={{
            ...menu,
            onColor: () => onOpen(row.id),
            onReset:
              paint.mode === "colour"
                ? () =>
                    onStructure(
                      { pipesPaint: { ...paint, mode: "standard" } },
                      "Цвет труб: как в игре",
                    )
                : undefined,
          }}
        >
          <V1Field label={tr("Цвет труб")}>
            <ColorSwatches
              label={tr("Цвет труб")}
              colours={HANGAR_PIPES_SWATCHES}
              auto="Как в игре"
              value={paint.mode === "colour" ? paint.colour : null}
              onChange={(colour) =>
                onStructure(
                  {
                    pipesPaint: colour
                      ? { ...paint, mode: "colour", colour }
                      : { ...paint, mode: "standard" },
                  },
                  colour ? "Цвет труб: цвет" : "Цвет труб: как в игре",
                )
              }
            />
          </V1Field>
        </V1Row>
      );
    }
    return (
      <V1Row
        key={row.id}
        id={row.id}
        title={tr(row.title)}
        meta={shown ? tr("Как в игре") : null}
        thumb={icon(row.Icon)}
        tooltip={tr(row.hint)}
        changed={!shown}
        state={shown ? null : "hidden"}
        menu={menu}
        onPick={onOpen}
      />
    );
  };

  const setLights = (patch, step) =>
    onStructure({ lights: { ...lights, ...patch } }, step);
  const lampWords = {
    on: tr("Горят"),
    off: tr("Тёмные"),
    removed: tr("Убраны"),
  };

  const emblemSection = (kind) =>
    emblems ? (
      <EmblemSection
        edit={{ ...emblems, setPlacing: onPlacing || emblems.setPlacing }}
        kind={kind}
        sizeRange={HANGAR_EMBLEM_SIZE}
        resetLabel={tr("Над воротами")}
        onReset={() =>
          emblems.patch(
            {
              point: [...HANGAR_DECAL.point],
              normal: [...HANGAR_DECAL.normal],
              angle: 0,
            },
            "Эмблема: над воротами",
          )
        }
        intro={
          kind === "text"
            ? tr(
                "Надписи — сколько нужно, каждая со своими словами, шрифтом (можно свой файл шрифта), высотой букв, цветом и прозрачностью. Новая встаёт внутри, на перемычку над воротами, — её можно передвинуть на любую стену.",
              )
            : tr(
                "Картинки (PNG, JPEG, WebP, BMP, GIF, AVIF) — сколько нужно, каждая со своим местом. Прозрачный фон PNG сохраняется: на стене будет только сам рисунок. Новая встаёт внутри, на перемычку над воротами, — её можно передвинуть на любую стену.",
              )
        }
        note={
          kind === "text"
            ? tr(
                "Надпись стоит прямо, как её видят перед стеной, с вашим поворотом; ширина — по словам. В игре она встанет плашкой перед стеной. Надписи едут в код для друга словами.",
              )
            : tr(
                "Эмблема стоит прямо, как её видят перед стеной, с вашим поворотом; ширина — по пропорциям. Перемычка над воротами — около 7 м. В игре эмблема встанет плашкой перед стеной. Картинки остаются на этом компьютере: в код для друга они не едут.",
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
        summary={tr("Весь ангар одним видом")}
        applied={Boolean(oneColour)}
      >
        <HangarAll
          project={project}
          oneColour={oneColour}
          onOneColour={onOneColour}
          onPreset={onPreset}
          onStructure={onStructure}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Снаружи")}>
        {finishRow({
          id: "outside",
          title: "Стены снаружи",
          settings: project.outside,
          modes: hangarSideOptions(),
          studio: hangarStudio("outside", tr("Стены снаружи")),
          hints: wallHints(),
          rowIcon: House,
          reset: { ...base.outside },
          onChange: (patch, step) => onSide("outside", patch, step),
        })}
        {colourRow({
          id: "rust",
          title: "Ржавчина",
          tooltip:
            "Пятна, потёки и рольставни как в игре. Выберите цвет — перекрасится только ржавчина.",
          value: rust.mode === "colour" ? rust.colour : null,
          swatches: HANGAR_RUST_SWATCHES,
          label: "Цвет ржавчины",
          rowIcon: Drop,
          onColour: (colour) =>
            onStructure(
              {
                rust: colour
                  ? { ...rust, colour, mode: "colour" }
                  : { ...rust, mode: "standard" },
              },
              colour ? "Ржавчина: цвет" : "Ржавчина: как в игре",
            ),
        })}
      </V1Group>
      <V1Group title={tr("Внутри")}>
        {finishRow({
          id: "inside",
          title: "Стены внутри",
          settings: project.inside,
          modes: hangarSideOptions(),
          studio: hangarStudio("inside", tr("Стены внутри")),
          hints: wallHints(),
          rowIcon: Door,
          reset: { ...base.inside },
          onChange: (patch, step) => onSide("inside", patch, step),
        })}
        {finishRow({
          id: "ceiling",
          title: "Потолок",
          settings: project.ceiling,
          modes: hangarCeilingOptions(),
          inherit: { mode: "inside", label: "Как у стен" },
          studio: hangarStudio("ceiling", tr("Потолок"), "ap1_01_hangre_1"),
          hints: {
            ...wallHints(),
            standard: "Штатная гофра потолка ангара из вашей GTA V.",
            inside: "Потолок той же отделки, что синие стены внутри.",
          },
          rowIcon: GridFour,
          reset: { ...base.ceiling },
          onChange: (patch, step) => onSide("ceiling", patch, step),
        })}
        {finishRow({
          id: "floor",
          title: "Пол",
          settings: project.floor,
          modes: hangarFloorOptions(),
          inherit: { mode: "inside", label: "Как у стен внутри" },
          studio: hangarStudio("floor", tr("Пол")),
          hints: {
            standard: "Штатный бетон пола ангара из вашей GTA V.",
            inside: "Пол той же отделки, что стены внутри.",
          },
          rowIcon: Square,
          reset: { ...base.floor },
          onChange: onFloor,
        })}
        <V1Row
          id="markings"
          title={tr("Разметка пола")}
          meta={project.markings ? tr("Как в игре") : null}
          thumb={icon(Selection)}
          tooltip={
            project.markings
              ? tr("Линии и знаки стоянки поверх пола, как в игре.")
              : tr("Разметки нет: пол чистый.")
          }
          changed={changedOf.markings}
          state={project.markings ? null : "hidden"}
          menu={{
            stock: true,
            hidden: !project.markings,
            onHide: () => onStructure({ markings: false }, "Разметка: убрать"),
            onShow: () => onStructure({ markings: true }, "Разметка: включить"),
          }}
          onPick={onOpen}
        />
        {houseSurfaces.map((surface) => {
          const paint = house.paint?.[surface];
          const set = (patch, step) =>
            onStructure(
              {
                house: {
                  ...house,
                  paint: {
                    ...house.paint,
                    [surface]: {
                      mode: "standard",
                      colour: HANGAR_HOUSE_COLOURS[surface],
                      ...paint,
                      ...patch,
                    },
                  },
                },
              },
              step,
            );
          return colourRow({
            id: `house:${surface}`,
            title: HOUSE_TITLES[surface],
            tooltip:
              "Красится домик у торца зала, как его видно из ангара. Светотень листа остаётся, как у стен.",
            value: paint?.mode === "colour" ? paint.colour : null,
            swatches: HOUSE_SWATCHES[surface],
            label: HOUSE_TITLES[surface],
            rowIcon: House,
            onColour: (colour) =>
              colour
                ? set(
                    { colour, mode: "colour" },
                    `${HOUSE_STEPS[surface]}: цвет`,
                  )
                : set(
                    { mode: "standard" },
                    `${HOUSE_STEPS[surface]}: как в игре`,
                  ),
          });
        })}
      </V1Group>
      <V1Group title={tr("Конструкции")}>
        {STRUCTURE_ROWS.filter((row) => !row.onTrusses || project.trusses).map(
          structureRow,
        )}
      </V1Group>
      <V1Group title={tr("Свет")}>
        <V1Row
          id="lamps"
          title={tr("Лампы")}
          meta={lampWords[lampState]}
          thumb={icon(LAMP_ICONS[lampState])}
          swatch={lit && lights.mode === "colour" ? lights.colour : null}
          changed={changedOf.lamps}
          state={lampState === "removed" ? "hidden" : null}
          menu={{
            onColor: () => onOpen("lamps"),
            onReset: changedOf.lamps
              ? () =>
                  onStructure(
                    {
                      ...HANGAR_LAMP_PATCHES.on,
                      lights: { ...lights, mode: "standard" },
                    },
                    "Вернуть как было",
                  )
              : undefined,
            stock: true,
            hidden: lampState === "removed",
            onHide: () =>
              onStructure(
                { ...HANGAR_LAMP_PATCHES.removed },
                tr(LAMP_STEPS.removed),
              ),
            onShow: () =>
              onStructure({ ...HANGAR_LAMP_PATCHES.on }, tr(LAMP_STEPS.on)),
          }}
        >
          {/* Подписи над плитками нет: строка и так «Лампы». */}
          <V1Gallery
            items={["on", "off", "removed"].map((state) => ({
              id: state,
              label: lampWords[state],
              icon: icon(LAMP_ICONS[state]),
            }))}
            value={lampState}
            onChange={(next) =>
              onStructure(
                { ...HANGAR_LAMP_PATCHES[next] },
                tr(LAMP_STEPS[next]),
              )
            }
          />
          {lit ? (
            <V1Field label={tr("Свет ламп")}>
              <ColorSwatches
                label={tr("Цвет света")}
                colours={HANGAR_LIGHT_SWATCHES}
                auto="Как в игре"
                value={lights.mode === "colour" ? lights.colour : null}
                onChange={(colour) =>
                  colour
                    ? setLights(
                        { mode: "colour", colour },
                        tr("Свет ламп: цвет света"),
                      )
                    : setLights({ mode: "standard" }, tr("Свет ламп: режим"))
                }
              />
            </V1Field>
          ) : null}
          {lit && lights.mode === "colour" ? (
            <V1Fine count={1} defaultOpen>
              <Slider
                label={tr("Сила света")}
                value={lights.intensity}
                min={HANGAR_LIGHT_INTENSITY[0]}
                max={HANGAR_LIGHT_INTENSITY[1]}
                step={5}
                format={percentText}
                onChange={(intensity) =>
                  setLights({ intensity }, tr("Свет ламп: сила света"))
                }
              />
            </V1Fine>
          ) : null}
        </V1Row>
      </V1Group>
      <V1Group title={tr("Рисунки и модели")}>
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
      </V1Group>
    </V1Layers>
  );
}
