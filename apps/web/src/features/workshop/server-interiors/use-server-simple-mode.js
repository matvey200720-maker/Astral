/*
 * «Интерьеры серверов», простой режим: данные группы для панели (`ServerSimpleInspector.jsx`) и кадра. Группы — из листов кадра (внутри — текущего
 * помещения, снаружи — здания), штатные вещи — из «Предметов» (`simple`). Один цвет группы — одна запись работы, то есть один шаг отмены; тяжёлое
 * обновление кадра идёт переходом со следующего кадра, «Обновляю…» — сразу (`paintGate`, `simple-paint-gate.jsx`). `mark` — что подсветить в кадре, пока курсор на вкладке или на «Цвете».
 */

import { useCallback, useMemo, useRef, useState } from "react";
import { tr } from "../../../locales/ui.js";
import { exteriorCategoryResolver } from "./server-interiors-exterior-groups.js";
import { useSheetOpacity } from "./server-interiors-overlays.js";
import { createPaintGate } from "./simple-paint-gate.jsx";
import { SERVER_INTERIORS_ITEM_COPIES } from "./server-interiors-own-look.js";
import { LIGHT_TAB, applyLight, lightLamps, lightState } from "./server-interiors-light.js";
import {
  FLOOR_PARTS,
  SIMPLE_GROUPS,
  SIMPLE_TABS,
  applyGroupColour,
  exteriorGroups,
  floorParts,
  groupState,
  planCopies,
  roomSheetGroups,
  spillOf,
} from "./server-interiors-simple.js";

const NONE = Object.freeze([]);
const NO_STOCK = Object.freeze({ items: NONE, locked: 0, composite: 0 });
/* Подсветка группы — все её поверхности разом: предел копий подсветки кадра для неё выше обычного. */
const MARK_LIMIT = 2000;

/**
 * `active` — взят инструмент простого режима; `tab` — группа; `asset` и `sheets` — сцена кадра и её правимые листы; `layerWork`, `editLayer` — слой
 * работы; `source` — картинки листов (по ним видно наложения); `stock` — `simple` из «Предметов»; `label` — имя интерьера для подписи отмены;
 * `lockOf(лист)` — замок общего листа или листа окружения (снаружи): такие листы в группу не входят и не красятся, их число — `counts.shared`; `editWork` — правка всей
 * работы интерьера (свет лежит не в слое листов и вещей); вкладка «Свет» есть только внутри.
 */
export function useServerSimpleMode({ active, tab, outside, exterior, asset, sheets, layerWork, source, stock = NO_STOCK, editLayer, editWork = null, label, lockOf = null }) {
  const split = useMemo(() => {
    if (!active) return null;
    return outside ? exteriorGroups(asset, sheets, exteriorCategoryResolver(exterior), lockOf) : { groups: roomSheetGroups(sheets), locked: null };
  }, [active, outside, asset, sheets, exterior, lockOf]);
  /* «Пол» снаружи — по частям (дорога, тротуары, газон…): цвет ложится на выбранную часть, а не на весь участок разом. */
  const parts = useMemo(() => (outside && split ? floorParts(split.groups.floor, split.locked?.floor) : NONE), [outside, split]);
  const [wantedPart, setWantedPart] = useState(null);
  const floorPart = parts.some((part) => part.id === wantedPart) ? wantedPart : parts[0]?.id || null;
  const groups = useMemo(() => {
    const base = split?.groups || null;
    if (!base || !parts.length) return base;
    return { ...base, ...Object.fromEntries(parts.map((part) => [`floor:${part.id}`, part.sheets])) };
  }, [split, parts]);
  /* Выбранное в панели: группа, а у «Пола» снаружи — его часть (`floor:<часть>`). Подсветка цвета и запись идут по нему. */
  const partShown = tab === "floor" && floorPart ? floorPart : null;
  const selection = partShown ? `floor:${partShown}` : tab;
  const group = groups?.[selection] || NONE;
  const names = useMemo(() => group.map((sheet) => sheet.name), [group]);
  const { overlays, pending } = useSheetOpacity(names, sheets, source);
  const items = active && tab === "objects" && !outside ? stock.items : NONE;
  const plan = useMemo(
    () => planCopies({ entities: layerWork.entities, items, modelOfKey: stock.modelOfKey, limit: SERVER_INTERIORS_ITEM_COPIES }),
    [layerWork.entities, items, stock],
  );
  const state = useMemo(() => groupState(layerWork, { names, items: plan.fit }), [layerWork, names, plan]);
  const spill = useMemo(() => spillOf(group, tab), [group, tab]);

  /* «Обновляю…» и переход живут в крошечном компоненте (`simple-paint-gate.jsx`): флаг ожидания не перерисовывает весь редактор на щелчке. */
  const [paintGate] = useState(createPaintGate);
  const apply = useCallback(
    (colour) => {
      const part = partShown ? FLOOR_PARTS.find((item) => item.id === partShown)?.label : "";
      const title = tr(SIMPLE_GROUPS.find((item) => item.id === tab)?.label || "") + (part ? `: ${tr(part)}` : "");
      const text = `${label}: ${title}: ${colour ? tr("Цвет") : tr("Как в игре")}`;
      paintGate.paint(() =>
        editLayer(
          /* «Как в игре» снимает цвет и у тех, кому копии уже не хватает. */
          (layer) => applyGroupColour(layer, { names, overlays, colour, items: colour ? plan.fit : items }),
          text,
        ),
      );
    },
    [tab, partShown, label, editLayer, names, overlays, plan, items, paintGate],
  );

  /* Свет: цвет и сила ламп моделей. Кадр показывает только саму правку (добавку к виду «как в игре» возле ближних ламп, приблизительно): нет правки — ламп нет, и вкладка «Свет» не меняет картинку. */
  const lit = !outside && Boolean(editWork);
  const light = useMemo(() => lightState(lit ? layerWork : null), [lit, layerWork]);
  const lampsShown = lit && Boolean(layerWork.light);
  const lamps = useMemo(() => (lampsShown ? lightLamps(asset, layerWork.light) : null), [lampsShown, asset, layerWork.light]);
  const lampCount = Array.isArray(asset?.lamps) ? asset.lamps.length : 0;
  const changeLight = useCallback(
    (patch, what) => editWork?.((current) => applyLight(current, patch), `${label}: ${tr(LIGHT_TAB.label)}: ${tr(what)}`),
    [editWork, label],
  );

  const [hovered, setHovered] = useState(null);
  /* Подсветка листов под курсором — тот же объект, пока набор листов тот же: перекраска пересчитывает группы, и новый объект заставлял кадр снять и заново построить контуры всех их листов (казино, «Объекты и мебель»: два раза по ~20 мс на каждую перекраску). */
  const lastMark = useRef({ key: "", mark: null });
  const mark = useMemo(() => {
    if (!groups || !hovered) return null;
    const wanted = new Set((groups[hovered] || []).map((sheet) => sheet.name));
    if (hovered === "objects" && !outside) for (const item of stock.items) for (const name of item.names) wanted.add(name);
    if (!wanted.size) return null;
    const key = `${hovered}|${[...wanted].sort().join("|")}`;
    if (lastMark.current.key === key) return lastMark.current.mark;
    const next = { where: (info) => wanted.has(String(info?.name || "").toLowerCase()), limit: MARK_LIMIT };
    lastMark.current = { key, mark: next };
    return next;
  }, [groups, hovered, outside, stock]);

  return {
    tabs: lit ? SIMPLE_TABS : SIMPLE_GROUPS,
    light: { ...light, lamps: lampCount, stats: asset?.lampStats || null, change: changeLight },
    lamps,
    group,
    counts: {
      sheets: names.length - state.kept,
      items: plan.fit.length + plan.dropped.length,
      copies: plan.copies,
      dropped: plan.dropped.length,
      locked: active && tab === "objects" ? stock.locked : 0,
      composite: active && tab === "objects" ? stock.composite : 0,
      shared: partShown ? parts.find((part) => part.id === partShown)?.locked.length || 0 : split?.locked?.[tab]?.length || 0,
    },
    state,
    spill,
    measuring: pending,
    apply,
    paintGate,
    mark,
    onHover: setHovered,
    /* Части «Пола» снаружи: строка выбора под вкладками, когда частей больше одной. `selection` — что подсвечивать у строки цвета. */
    floor: { parts: parts.length > 1 ? parts : NONE, value: partShown, choose: setWantedPart },
    selection,
  };
}
