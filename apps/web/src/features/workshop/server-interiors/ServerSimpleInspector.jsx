/*
 * «Интерьеры серверов», простой режим — первый экран редактора: вкладки «Стены», «Пол», «Крыша», «Объекты и мебель», один цвет на всю группу. Что
 * покрасится и что нет, сказано до нажатия: сколько листов и своих копий, чем ещё покрыты листы группы, что останется как в игре. Выбор отдельной вещи —
 * следующим инструментом (строка внизу).
 */

import { useRef } from "react";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import ChoiceRadioGroup from "../../../components/ui/ChoiceRadioGroup.jsx";
import ColourRow from "../../../components/ui/ColourRow.jsx";
import ListGroup from "../../../components/ui/ListGroup.jsx";
import NavRow from "../../../components/ui/NavRow.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";
import { ARENA_SWATCHES } from "../arena-editor/arena-text.js";
import { SERVER_INTERIORS_ITEM_COPIES } from "./server-interiors-own-look.js";
import Slider from "../../../components/ui/Slider.jsx";
import { SIMPLE_GROUPS } from "./server-interiors-simple.js";
import { PaintBusy } from "./simple-paint-gate.jsx";

const TAB_ID = "server-simple-tab-";
const groupLabel = (id) => tr(SIMPLE_GROUPS.find((group) => group.id === id)?.label || "");

/* Вкладка «Свет»: цвет и сила света ламп моделей помещения; что кадр показывает приблизительно, а в игре свет живёт в модели, сказано здесь же. */
function LightPanel({ light }) {
  return (
    <div data-server-simple-light="">
      <ListGroup>
        <ColourRow
          key="light"
          value={light.colour}
          caption={light.colour ? undefined : tr("Как в игре")}
          colours={ARENA_SWATCHES}
          onChange={(colour) => light.change({ colour }, "Цвет")}
          onClear={() => light.change({ colour: null }, "Как в игре")}
          data-server-simple-colour=""
        />
      </ListGroup>
      <Slider
        label={tr("Сила света")}
        value={light.percent}
        min={0}
        max={400}
        step={5}
        unit="%"
        onChange={(value) => light.change({ intensity: value / 100 }, "Сила света")}
      />
      {light.lamps ? null : <p className="fx-hint">{tr("В этой комнате нет ламп с настраиваемым светом.")}</p>}
      {light.stats?.models ? (
        <p className="fx-hint" data-server-light-count="">
          {trFill("Правка света затронет в этом интерьере моделей: {0}, ламп: {1}.", light.stats.models, light.stats.lights)}
        </p>
      ) : null}
      {light.stats?.composite ? (
        <p className="fx-hint" data-server-light-composite="">
          {trFill("Составных моделей со светом: {0}. Их свет не меняется.", light.stats.composite)}
        </p>
      ) : null}
      <p className="fx-hint">{tr("В кадре свет показан приблизительно: светят ближние лампы комнаты.")}</p>
      <p className="fx-hint">{tr("В игре свет ляжет по всем лампам этих моделей, в том числе в других комнатах: свет записан в модели.")}</p>
      <p className="fx-hint">{tr("Запечённый в стены свет и свечение плафонов не меняются.")}</p>
      {light.colour || light.percent !== 100 ? (
        <ActionRows
          label={tr("Как в игре")}
          actions={[{ id: "light-game", label: tr("Вернуть свет как в игре"), onClick: () => light.change({ colour: null, intensity: 1 }, "Как в игре") }]}
        />
      ) : null}
    </div>
  );
}

/* Вкладка под курсором: id кнопки — `server-simple-tab-<группа>`. */
const tabUnder = (event) => {
  const id = event.target?.closest?.(`[id^="${TAB_ID}"]`)?.id || "";
  return id.slice(TAB_ID.length) || null;
};

/* Часть «Пола» под курсором: плитка с `data-choice` — подсветка `floor:<часть>`. */
const partUnder = (event) => {
  const value = event.target?.closest?.("[data-choice]")?.getAttribute("data-choice") || "";
  return value ? `floor:${value}` : null;
};

function Notes({ tab, counts, state, spill }) {
  return (
    <>
      {spill.length ? (
        <p className="fx-hint" data-server-simple-spill="">
          {trFill("Эти листы лежат и здесь: {0}.", spill.map(groupLabel).join(", "))}
        </p>
      ) : null}
      {counts.sheets ? <p className="fx-hint">{tr("Цвет ложится на всё, где есть эти листы")}.</p> : null}
      {counts.dropped ? (
        <p className="fx-hint" role="alert">
          {trFill("Своих копий ставится не больше {0}: вещей, что останутся как в игре, {1}.", SERVER_INTERIORS_ITEM_COPIES, counts.dropped)}
        </p>
      ) : null}
      {state.kept ? <p className="fx-hint">{trFill("Листы со своей картинкой или узором цвет группы не берут: {0}.", state.kept)}</p> : null}
      {counts.shared ? (
        <p className="fx-hint" data-server-simple-shared="">
          {trFill("Не красятся: {0}. Эти листы общие с городом и соседними зданиями или из окружения: правка перекрасила бы и их.", counts.shared)}
        </p>
      ) : null}
      {tab === "objects" && counts.locked ? (
        <p className="fx-hint" data-server-simple-locked="">
          {trFill("Штатные вещи на этом сервере пока не красятся: не проверено в игре. Их здесь: {0}.", counts.locked)}
        </p>
      ) : null}
      {tab === "objects" && counts.composite ? (
        <p className="fx-hint">{trFill("Вещей с составной моделью: {0}. Своей копии они пока не получают.", counts.composite)}</p>
      ) : null}
    </>
  );
}

/** `simple` — `useServerSimpleMode`; `tab`, `onTab` — группа; `onDetails` — к «Предметам»; `loading` — сцена ещё собирается. */
export default function ServerSimpleInspector({ simple, tab, onTab, onDetails, loading = false }) {
  useTr();
  const { counts, state, spill, measuring, apply, paintGate, onHover, light } = simple;
  /* Курсор над строкой цвета: потеря фокуса (кнопка цвета ушла после щелчка) подсветку не гасит, пока курсор там. */
  const pointerInside = useRef(false);
  const tabs = simple.tabs || SIMPLE_GROUPS;
  const floorParts = simple.floor?.parts || [];
  /* Что подсвечивать, пока курсор на строке цвета: группа или часть «Пола». */
  const selection = simple.selection || tab;
  const onLight = tab === "light" && tabs.some((one) => one.id === "light");
  const nothing = !counts.sheets && !counts.items && !state.kept && !counts.locked && !counts.composite;
  const sharedNote =
    nothing && counts.shared ? (
      <p className="fx-hint" data-server-simple-shared="">
        {trFill("Не красятся: {0}. Эти листы общие с городом и соседними зданиями или из окружения: правка перекрасила бы и их.", counts.shared)}
      </p>
    ) : null;
  return (
    <div className="items-editor server-simple" data-server-simple={tab}>
      <div onPointerOver={(event) => onHover(tabUnder(event))} onPointerLeave={() => onHover(null)}>
        <SegmentedControl
          label={tr("Что красить")}
          size="sm"
          options={tabs.map((group) => ({ value: group.id, id: `${TAB_ID}${group.id}`, label: tr(group.label) }))}
          value={tab}
          onChange={onTab}
        />
      </div>
      {tab === "floor" && floorParts.length ? (
        /* «Пол» снаружи — по частям: цвет ложится на выбранную часть, а не на всю дорогу и землю участка разом (слово владельца 06.12.2026). */
        <div onPointerOver={(event) => onHover(partUnder(event))} onPointerLeave={() => onHover(null)} data-server-simple-floor="">
          <ChoiceRadioGroup
            label={tr("Что красить")}
            options={floorParts.map((part) => ({ value: part.id, title: tr(part.label) }))}
            value={simple.floor.value}
            onChange={simple.floor.choose}
          />
        </div>
      ) : null}
      {onLight ? (
        <LightPanel light={light} />
      ) : loading ? (
        <div role="status" aria-busy="true">
          <p className="fx-hint">{tr("Считаю листы…")}</p>
          <Skeleton line />
        </div>
      ) : nothing ? (
        <>
          <p className="fx-hint">{tr("Здесь красить нечего.")}</p>
          {sharedNote}
        </>
      ) : (
        <>
          <p className="fx-hint" data-server-simple-count="">
            {counts.items
              ? trFill("Листов: {0}. Штатных вещей: {1}, своих копий понадобится: {2}.", counts.sheets, counts.items, counts.copies)
              : trFill("Листов: {0}.", counts.sheets)}
          </p>
          {measuring ? (
            <div role="status" aria-busy="true">
              <p className="fx-hint">{tr("Считаю листы…")}</p>
              <Skeleton line />
            </div>
          ) : (
            <div
              onPointerEnter={() => {
                pointerInside.current = true;
                onHover(selection);
              }}
              onPointerLeave={() => {
                pointerInside.current = false;
                onHover(null);
              }}
              onFocus={() => onHover(selection)}
              onBlur={(event) => {
                if (!pointerInside.current && !event.currentTarget.contains(event.relatedTarget)) onHover(null);
              }}
            >
              <ListGroup>
                <ColourRow
                  key={tab}
                  value={state.colour}
                  caption={state.mixed ? tr("Разные цвета") : undefined}
                  colours={ARENA_SWATCHES}
                  onChange={apply}
                  onClear={() => apply(null)}
                  data-server-simple-colour=""
                />
              </ListGroup>
            </div>
          )}
          {state.mixed && state.painted ? (
            <ActionRows label={tr("Как в игре")} actions={[{ id: "game", label: tr("Вернуть группу как в игре"), onClick: () => apply(null) }]} />
          ) : null}
          <Notes tab={tab} counts={counts} state={state} spill={spill} />
          <PaintBusy gate={paintGate} />
        </>
      )}
      <ListGroup>
        <NavRow title={tr("Подробно по вещам и листам")} onOpen={onDetails} />
      </ListGroup>
    </div>
  );
}
