/*
 * Интерьеры серверов в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/interiors-{paint,light,items,sheets}/V1*.png`). Прежние панели (`ServerSimpleInspector`, `ServerItemsInspector`,
 * `ServerSheetsInspector`) не тронуты: этот вид включает `workshopV1Enabled()` у входа в `ServerInteriorEditor`.
 *
 * Четыре прежних раздела — строки одной панели слоёв: «Всё сразу» (все объекты и мебель одним цветом), «Помещение» (снаружи «Здание»: стены,
 * пол, потолок или крыша — один цвет на группу), «Свет» (цвет и сила всех ламп, только внутри), «Подробно по вещам и листам» («Предметы» и
 * «Листы» — прежние панели внутри строки, рядом с кадром, и «Модели», если план их разрешил). Открытая строка — это взятый инструмент: строка
 * покраски — простой режим с её группой, «Предметы» и «Листы» — свои инструменты, поэтому щелчок в кадре делает то же, что раньше, и открывает
 * свою строку. Состояние и правки — прежние (`useServerSimpleMode`, `useServerInteriorSheets`, `editLayer`, `editWork`); своё здесь — только
 * свёрнута ли открытая строка.
 */

import { startTransition, useMemo, useState } from "react";
import ChoiceRadioGroup from "../../../components/ui/ChoiceRadioGroup.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  Cube,
  GridFour,
  Images,
  Lightbulb,
  Stack,
  Wall,
} from "../../../components/ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import { V1HelpRow } from "../v1-world/row-parts-v1.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";
import { ARENA_SWATCHES } from "../arena-editor/arena-text.js";
import { INTERIORS_ITEMS_TOOL } from "../majestic-interiors-editor/use-interiors-items.jsx";
import { SERVER_INTERIOR_MODELS_TOOL_ID } from "./models/use-server-interior-models.jsx";
import { exteriorCategoryResolver } from "./server-interiors-exterior-groups.js";
import { applyLight } from "./server-interiors-light.js";
import { SERVER_INTERIORS_ITEM_COPIES } from "./server-interiors-own-look.js";
import {
  SIMPLE_GROUPS,
  applyGroupColour,
  exteriorGroups,
  groupState,
  roomSheetGroups,
} from "./server-interiors-simple.js";
import { PaintBusy } from "./simple-paint-gate.jsx";

const NONE = Object.freeze([]);
const NO_OVERLAYS = new Set();
const NO_STOCK = Object.freeze({ items: NONE });

/* Строка покраски → группа простого режима. «Всё сразу» — группа «Объекты и мебель». */
const ROW_TAB = Object.freeze({
  all: "objects",
  walls: "walls",
  floor: "floor",
  roof: "roof",
  light: "light",
});
const PAINT_ROWS = Object.freeze(["walls", "floor", "roof"]);

/** Какая строка открыта при этом инструменте и группе простого режима. */
export function rowOfTool(tool, tab) {
  if (tool === "simple") return tab === "objects" ? "all" : tab;
  if (tool === SERVER_INTERIOR_MODELS_TOOL_ID) return "models";
  return tool;
}

/* Подписи строк — русские ключи словаря, переводятся здесь, в месте отрисовки. */
const groupWord = (id) =>
  SIMPLE_GROUPS.find((group) => group.id === id)?.label || "";
const rowTitle = (id, outside) =>
  id === "roof" && !outside ? "Потолок" : groupWord(id);
const ROW_META = Object.freeze({
  walls: "Один цвет на все стены",
  floor: "Один цвет на весь пол",
  roof: "Один цвет на весь потолок",
});
const rowMeta = (id, outside, parts) =>
  id === "floor" && parts
    ? "Дорога, тротуары, газон — по частям"
    : id === "roof" && outside
      ? "Один цвет на всю крышу"
      : ROW_META[id];
const ROW_ICON = Object.freeze({
  walls: <Wall aria-hidden="true" />,
  floor: <GridFour aria-hidden="true" />,
  roof: <Stack aria-hidden="true" />,
});

/* Что ещё сказать о группе до нажатия: те же строки, что у прежней панели простого режима. */
function GroupNotes({ tab, counts, state, spill }) {
  return (
    <>
      {spill.length ? (
        <p className="fx-hint" data-server-simple-spill="">
          {trFill(
            "Эти листы лежат и здесь: {0}.",
            spill.map((id) => tr(groupWord(id))).join(", "),
          )}
        </p>
      ) : null}
      {counts.sheets ? (
        <p className="fx-hint">
          {tr("Цвет ложится на всё, где есть эти листы")}.
        </p>
      ) : null}
      {counts.dropped ? (
        <p className="fx-hint" role="alert">
          {trFill(
            "Своих копий ставится не больше {0}: вещей, что останутся как в игре, {1}.",
            SERVER_INTERIORS_ITEM_COPIES,
            counts.dropped,
          )}
        </p>
      ) : null}
      {state.kept ? (
        <p className="fx-hint">
          {trFill(
            "Листы со своей картинкой или узором цвет группы не берут: {0}.",
            state.kept,
          )}
        </p>
      ) : null}
      {counts.shared ? (
        <p className="fx-hint" data-server-simple-shared="">
          {trFill(
            "Не красятся: {0}. Эти листы общие с городом и соседними зданиями или из окружения: правка перекрасила бы и их.",
            counts.shared,
          )}
        </p>
      ) : null}
      {tab === "objects" && counts.locked ? (
        <p className="fx-hint" data-server-simple-locked="">
          {trFill(
            "Штатные вещи на этом сервере пока не красятся: не проверено в игре. Их здесь: {0}.",
            counts.locked,
          )}
        </p>
      ) : null}
      {tab === "objects" && counts.composite ? (
        <p className="fx-hint">
          {trFill(
            "Вещей с составной моделью: {0}. Своей копии они пока не получают.",
            counts.composite,
          )}
        </p>
      ) : null}
    </>
  );
}

const Counting = () => (
  <div role="status" aria-busy="true">
    <p className="fx-hint">{tr("Считаю листы…")}</p>
    <Skeleton line />
  </div>
);

/* Тело строки покраски: части пола снаружи, цвет группы, счёт листов и что не покрасится. `simple` — уже по этой группе. */
function GroupBody({ simple, tab, title, loading }) {
  const { counts, state, spill, measuring, apply, paintGate } = simple;
  const parts = simple.floor?.parts || NONE;
  const nothing =
    !counts.sheets &&
    !counts.items &&
    !state.kept &&
    !counts.locked &&
    !counts.composite;
  return (
    <>
      {tab === "floor" && parts.length ? (
        <V1Field label={tr("Что красить")}>
          <div data-server-simple-floor="">
            <ChoiceRadioGroup
              label={tr("Что красить")}
              options={parts.map((part) => ({
                value: part.id,
                title: tr(part.label),
              }))}
              value={simple.floor.value}
              onChange={simple.floor.choose}
            />
          </div>
        </V1Field>
      ) : null}
      {loading ? (
        <Counting />
      ) : nothing ? (
        <>
          <p className="fx-hint">{tr("Здесь красить нечего.")}</p>
          {counts.shared ? (
            <p className="fx-hint" data-server-simple-shared="">
              {trFill(
                "Не красятся: {0}. Эти листы общие с городом и соседними зданиями или из окружения: правка перекрасила бы и их.",
                counts.shared,
              )}
            </p>
          ) : null}
        </>
      ) : (
        <>
          {measuring ? (
            <Counting />
          ) : (
            <V1Field
              label={tr("Цвет")}
              value={state.mixed ? tr("Разные цвета") : null}
            >
              <ColorSwatches
                label={title}
                colours={ARENA_SWATCHES}
                auto="Как в игре"
                value={state.colour}
                onChange={(colour) => apply(colour || null)}
              />
            </V1Field>
          )}
          <p className="fx-hint" data-server-simple-count="">
            {counts.items
              ? trFill(
                  "Листов: {0}. Штатных вещей: {1}, своих копий понадобится: {2}.",
                  counts.sheets,
                  counts.items,
                  counts.copies,
                )
              : trFill("Листов: {0}.", counts.sheets)}
          </p>
          <GroupNotes tab={tab} counts={counts} state={state} spill={spill} />
          <PaintBusy gate={paintGate} />
        </>
      )}
    </>
  );
}

/* Тело строки «Свет»: цвет всех ламп, сила — тонкой настройкой, честные строки о том, как свет ляжет в игре. */
function LightBody({ light }) {
  return (
    <div data-server-simple-light="">
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={tr("Свет")}
          colours={ARENA_SWATCHES}
          auto="Как в игре"
          value={light.colour}
          onChange={(colour) =>
            colour
              ? light.change({ colour }, "Цвет")
              : light.change({ colour: null }, "Как в игре")
          }
        />
      </V1Field>
      <V1Fine count={1} defaultOpen>
        <Slider
          label={tr("Сила света")}
          value={light.percent}
          min={0}
          max={400}
          step={5}
          unit="%"
          onChange={(value) =>
            light.change({ intensity: value / 100 }, "Сила света")
          }
        />
      </V1Fine>
      {light.lamps ? null : (
        <p className="fx-hint">
          {tr("В этой комнате нет ламп с настраиваемым светом.")}
        </p>
      )}
      {light.stats?.models ? (
        <p className="fx-hint" data-server-light-count="">
          {trFill(
            "Правка света затронет в этом интерьере моделей: {0}, ламп: {1}.",
            light.stats.models,
            light.stats.lights,
          )}
        </p>
      ) : null}
      {light.stats?.composite ? (
        <p className="fx-hint" data-server-light-composite="">
          {trFill(
            "Составных моделей со светом: {0}. Их свет не меняется.",
            light.stats.composite,
          )}
        </p>
      ) : null}
      <p className="fx-hint">
        {tr(
          "В кадре свет показан приблизительно: светят ближние лампы комнаты.",
        )}
      </p>
      <p className="fx-hint">
        {tr(
          "В игре свет ляжет по всем лампам этих моделей, в том числе в других комнатах: свет записан в модели.",
        )}
      </p>
      <p className="fx-hint">
        {tr("Запечённый в стены свет и свечение плафонов не меняются.")}
      </p>
    </div>
  );
}

/**
 * `tool`, `onTool` — взятый инструмент редактора; `tab`, `onTab` — группа простого режима; `simple` — `useServerSimpleMode` (по взятой группе);
 * `loading` — сцена ещё собирается; `outside` — «Снаружи»; `label` — имя интерьера (подписи отмены); `layerWork`, `editLayer`, `editWork` — из
 * `useServerInteriorWork`; `sheets` — `useServerInteriorSheets`; `asset`, `exterior` — сцена кадра и запись здания (группы «Снаружи»);
 * `stock` — штатные вещи простого режима (`items.simple`); `itemsPanel`, `sheetsPanel` — прежние панели «Предметов» и «Листов»; `models` —
 * `{ tool, panel }` «Моделей» или `null`.
 */
export default function ServerInteriorLayersV1({
  tool,
  onTool,
  tab,
  onTab,
  simple,
  loading = false,
  outside = false,
  label,
  layerWork,
  editLayer,
  editWork,
  sheets,
  asset = null,
  exterior = null,
  stock = NO_STOCK,
  itemsPanel = null,
  sheetsPanel = null,
  models = null,
}) {
  useTr();
  const current = rowOfTool(tool, tab);
  /* Своё у вида — только свёрнутая строка: открытая строка — это взятый инструмент, щелчок в кадре открывает свою. */
  const [closed, setClosed] = useState(null);
  /* Инструмент или группа сменились (щелчок в кадре, другая строка) — свёрнутость прежней строки забывается. */
  const [seen, setSeen] = useState(current);
  if (seen !== current) {
    setSeen(current);
    setClosed(null);
  }
  const open = closed === current ? null : current;
  const openRow = (id) => {
    if (ROW_TAB[id]) {
      onTab(ROW_TAB[id]);
      if (tool !== "simple") onTool("simple");
    } else onTool(id === "models" ? SERVER_INTERIOR_MODELS_TOOL_ID : id);
  };
  const onOpenChange = (id) => {
    if (!id) {
      setClosed(current);
      return;
    }
    setClosed(null);
    openRow(id);
  };

  /* Группы всех строк — для цвета справа, точки «есть правки» и «Вернуть как было» у свёрнутых. Снаружи группы считаются по сетке здания —
     только пока открыта покраска, как у самого простого режима. */
  const frameSheets = sheets.frameSheets;
  const lockOf = sheets.lockOf;
  const paintOpen = tool === "simple";
  const groups = useMemo(() => {
    if (!outside) return roomSheetGroups(frameSheets);
    if (!paintOpen || !asset) return null;
    return exteriorGroups(
      asset,
      frameSheets,
      exteriorCategoryResolver(exterior),
      lockOf,
    ).groups;
  }, [outside, paintOpen, asset, frameSheets, exterior, lockOf]);
  const stockItems = outside ? NONE : stock.items || NONE;
  const states = useMemo(() => {
    if (!groups) return {};
    const result = {};
    for (const { id } of SIMPLE_GROUPS)
      result[id] = groupState(layerWork, {
        names: (groups[id] || NONE).map((sheet) => sheet.name),
        items: id === "objects" ? stockItems : NONE,
      });
    return result;
  }, [groups, layerWork, stockItems]);
  const resetGroup = (id) => {
    const names = (groups?.[id] || NONE).map((sheet) => sheet.name);
    const items = id === "objects" ? stockItems : NONE;
    const text = `${label}: ${tr(groupWord(id))}: ${tr("Как в игре")}`;
    startTransition(() =>
      editLayer(
        (layer) =>
          applyGroupColour(layer, {
            names,
            overlays: NO_OVERLAYS,
            colour: null,
            items,
          }),
        text,
      ),
    );
  };
  const groupMenu = (id) => ({
    onColor: () => onOpenChange(id),
    onReset: states[id]?.painted ? () => resetGroup(id) : undefined,
  });
  const swatchOf = (id) =>
    states[id]?.painted && !states[id].mixed ? states[id].colour : null;

  const light = simple.light;
  const lit = (simple.tabs || NONE).some((one) => one.id === "light");
  const lightChanged = Boolean(light?.colour) || light?.percent !== 100;
  const sheetsChanged = Object.keys(layerWork?.sheets || {}).length > 0;
  const itemsChanged = Object.keys(layerWork?.entities || {}).length > 0;
  const changed =
    SIMPLE_GROUPS.filter(({ id }) => states[id]?.painted).length +
    (lit && lightChanged ? 1 : 0) +
    (sheetsChanged ? 1 : 0) +
    (itemsChanged ? 1 : 0);
  /* «Вернуть всё» — правки этого интерьера в кадре одним шагом отмены: листы, вещи и свет (снаружи — корпус здания). Свои модели остаются. */
  const resetAll = () => {
    const text = `${label}: ${tr("Вернуть всё")}`;
    startTransition(() => {
      if (outside) editLayer(() => ({ entities: {}, sheets: {} }), text);
      else
        editWork(
          (work) => ({
            ...applyLight(work, { colour: null, intensity: 1 }),
            entities: {},
            sheets: {},
          }),
          text,
        );
    });
  };

  const parts = (simple.floor?.parts || NONE).length > 0;
  const body = (id) =>
    ROW_TAB[id] === tab && tool === "simple" ? (
      <GroupBody
        simple={simple}
        tab={ROW_TAB[id]}
        title={tr(rowTitle(id === "all" ? "objects" : id, outside))}
        loading={loading}
      />
    ) : (
      /* Свёрнутая строка не той группы: тело появится, когда её откроют (группа сменится тем же нажатием). */
      <span hidden />
    );

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpenChange}
      className="server-interiors-layers-v1"
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed > 0 ? resetAll : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Все объекты и мебель одним цветом")}
        applied={Boolean(swatchOf("objects"))}
      >
        {body("all")}
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={outside ? tr("Здание") : tr("Помещение")}>
        {PAINT_ROWS.map((id) => (
          <V1HelpRow
            key={id}
            id={id}
            title={tr(rowTitle(id, outside))}
            meta={tr(rowMeta(id, outside, id === "floor" && parts))}
            thumb={ROW_ICON[id]}
            swatch={swatchOf(id)}
            changed={Boolean(states[id]?.painted)}
            menu={groupMenu(id)}
          >
            {body(id)}
          </V1HelpRow>
        ))}
      </V1Group>
      {lit && light ? (
        <V1Group title={tr("Свет")}>
          <V1Row
            id="light"
            title={tr("Все лампы")}
            meta={tr("Цвет · Сила света")}
            thumb={<Lightbulb aria-hidden="true" />}
            swatch={light.colour || null}
            changed={lightChanged}
            menu={{
              onColor: () => onOpenChange("light"),
              onReset: lightChanged
                ? () =>
                    light.change({ colour: null, intensity: 1 }, "Как в игре")
                : undefined,
            }}
          >
            {tool === "simple" && tab === "light" ? (
              <LightBody light={light} />
            ) : (
              <span hidden />
            )}
          </V1Row>
        </V1Group>
      ) : null}
      <V1Group title={tr("Подробно по вещам и листам")}>
        <V1Row
          id="items"
          title={tr(INTERIORS_ITEMS_TOOL.label)}
          meta={tr("Вещи по группам · цвет · блеск · картинка")}
          thumb={INTERIORS_ITEMS_TOOL.icon}
          changed={itemsChanged}
        >
          {tool === "items" && itemsPanel ? (
            <div className="server-interiors-v1-panel" data-v1-panel="items">
              {itemsPanel}
            </div>
          ) : (
            <span hidden />
          )}
        </V1Row>
        <V1Row
          id="sheets"
          title={tr("Листы")}
          meta={tr("Стены, пол, потолок и вещи по листам")}
          thumb={<Images aria-hidden="true" />}
          changed={sheetsChanged}
          menu={{
            onReset: sheetsChanged ? sheets.onReset : undefined,
          }}
        >
          {tool === "sheets" && sheetsPanel ? (
            <div className="server-interiors-v1-panel" data-v1-panel="sheets">
              {sheetsPanel}
            </div>
          ) : (
            <span hidden />
          )}
        </V1Row>
        {models?.tool ? (
          <V1HelpRow
            id="models"
            title={models.tool.label}
            meta={tr("Свои модели, картинки и гифки")}
            thumb={models.tool.icon || <Cube aria-hidden="true" />}
          >
            {tool === SERVER_INTERIOR_MODELS_TOOL_ID ? (
              <div className="server-interiors-v1-panel" data-v1-panel="models">
                {models.panel}
              </div>
            ) : (
              <span hidden />
            )}
          </V1HelpRow>
        ) : null}
      </V1Group>
    </V1Layers>
  );
}
