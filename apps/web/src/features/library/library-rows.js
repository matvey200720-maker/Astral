/*
 * Строки «Загрузок» (владелец, 14.12.2026): одна строка — одна вещь в игре.
 *
 * Плитка раздела (мини-карта, прицел, таймцикл…) — место в игре, а на нём могут стоять
 * несколько вещей сразу: два мода каталога, мод каталога и работа мастерской, работа
 * студии рядом с модом положения. Раньше плитка была одной строкой: она называлась по
 * первому моду, остальные не было видно, а корзина снимала всё разом. Теперь на каждую
 * вещь — своя строка со своим именем, своим карандашом и своей корзиной:
 *   • мод каталога — строка на мод (детальные слоты плитки — мини-карта, зум и
 *     положение — не склеиваются, мод каждого слота виден отдельно);
 *   • работа мастерской — строка на установку: точка отката и мод слоя одной записи —
 *     одна работа, а две разные записи — две строки.
 *
 * Модуль чистый: плитка и то, что на ней стоит, приходят параметрами; результат —
 * те же плитки, где место с несколькими вещами разложено на «виртуальные» плитки
 * (`{ ...плитка, rowKey, focus }`). `id` у них прежний — по нему плитку ищут картинка,
 * редактор и обложка; строку, отметку и корзину различает `rowKey`.
 */

import { ONE_PER_GAME_KINDS } from "./one-per-game.js";

const EMPTY = Object.freeze([]);

/** Идентификатор строки плитки: свой у виртуальной, прежний `id` у обычной. */
export const rowIdOf = (slot) => slot?.rowKey || slot?.id;

/**
 * Одна работа — одна установка: запись редактора даёт точку отката и (у фонарей, большой
 * карты) мод слоя, а студия — установку проекта. Они сводятся по записи, из которой
 * прочитаны; остальные установки (звуки, одежда, скины) — каждая своя.
 */
export function workKeyOf(unit) {
  const origin = unit?.origin;
  if (origin?.type === "project")
    return `project:${origin.projectId || ""}:${origin.installId || origin.index || ""}`;
  if (origin?.type === "key" && origin.key) return `key:${origin.key}`;
  return unit?.key || "";
}

/**
 * Ключ строки работы на плитке. Одна вещь в игре — одна строка (владелец, 14.12.2026), и «Моя мини-карта» с четырьмя действующими записями установок
 * (прежние не сняты: стопка точек глубже трёх, `kept`) была четырьмя одинаковыми строками (16.12.2026):
 *   • вид «один на игру» (мини-карта) — одна строка на игру, как бы ни называлась и из какого проекта пришла запись;
 *   • остальные установки проекта — на ту же работу того же вида и тех же мест одна строка;
 *   • запись без вида (прежние версии) — по `workKeyOf`, как раньше.
 */
export function standingKeyOf(unit) {
  const kind = unit?.installKind || "";
  if (kind && ONE_PER_GAME_KINDS.has(kind)) return `game:${kind}`;
  const origin = unit?.origin;
  if (origin?.type === "project" && kind && unit.slots?.length)
    return `project:${origin.projectId || ""}:${kind}:${[...unit.slots].sort().join(",")}`;
  return workKeyOf(unit);
}

const modUnit = (mod) => ({
  key: `mod:${mod.id}`,
  kind: "mod",
  modId: mod.id,
  name: mod.name,
});

/**
 * Что стоит на плитке — по строке на вещь.
 *
 * @param {{
 *   sectionId: string,
 *   slotIds: string[],
 *   modsInSlot: (sectionId: string, slotId: string) => object[],
 *   installedIds: { has: (id: string) => boolean },
 *   units?: object[],
 *   carried?: { has: (key: string) => boolean },
 * }} input
 *   `slotIds` — слоты плитки (у мини-карты их три); `modsInSlot` — моды слота в порядке
 *   каталога; `installedIds` — что стоит; `units` — установки мастерской (`readWorkshopInstallUnits`);
 *   `carried` — моды, у которых уже есть своя карточка на полке (звуки, эффекты, наборы графики, паки):
 *   плитка их не повторяет
 * @returns {{ rows: object[], skipped: number }} `rows` — `{ key, kind: "mod"|"work", mod?, mark?, units }`;
 *   `skipped` — сколько вещей плитка не стала повторять
 */
export function standingOnTile({
  sectionId,
  slotIds,
  modsInSlot,
  installedIds,
  units = EMPTY,
  carried = null,
}) {
  const rows = [];
  const seen = new Set();
  let skipped = 0;
  for (const slotId of slotIds)
    for (const mod of modsInSlot(sectionId, slotId) || EMPTY) {
      if (!installedIds.has(mod.id) || seen.has(mod.id)) continue;
      seen.add(mod.id);
      if (carried?.has(mod.id)) {
        skipped += 1;
        continue;
      }
      rows.push({
        key: `mod:${mod.id}`,
        kind: "mod",
        mod,
        mark: null,
        units: [modUnit(mod)],
      });
    }

  const works = new Map();
  for (const unit of units) {
    if (!unit?.slots?.some((slotId) => slotIds.includes(slotId))) continue;
    /* Мод каталога, что записан и установкой мастерской, — та же вещь, а не вторая строка. */
    if (unit.kind === "mod" && unit.modId && seen.has(unit.modId)) continue;
    if (unit.kind === "mod" && unit.modId && carried?.has(unit.modId)) {
      skipped += 1;
      continue;
    }
    const key = `work:${standingKeyOf(unit)}`;
    const work = works.get(key);
    if (work) work.units.push(unit);
    else works.set(key, { key, kind: "work", mod: null, units: [unit] });
  }
  for (const work of works.values()) {
    /* Имя, карандаш и источник — от самой новой записи: старые строки склеены под неё, а не наоборот. */
    const newest = [...work.units].sort((a, b) =>
      String(b.installedAt || "").localeCompare(String(a.installedAt || "")),
    );
    const named = newest.find((unit) => unit.name) || work.units[0];
    const source = newest.find((unit) => unit.sourceModId);
    rows.push({
      ...work,
      mark: {
        name: named?.name || "",
        ...(source ? { sourceModId: source.sourceModId } : {}),
      },
    });
  }
  return { rows, skipped };
}

/**
 * Плитки полки → строки полки.
 *
 * Плитка, на которой стоит одна вещь, остаётся как была (тот же объект, тот же `id`).
 * Плитка с несколькими — по виртуальной плитке на вещь. Плитка, где всё стоящее уже
 * показывают свои карточки, с полки уходит.
 *
 * @param {object[]} slots плитки полки раздела
 * @param {{
 *   sectionId: string,
 *   slotIdsIn: (sectionId: string, slotId: string) => string[],
 *   workshopModIndex: { modsForSlot: Function, installedIdSet: Set<string> },
 *   installUnits?: object[],
 *   carried?: { has: (key: string) => boolean },
 *   keepEmpty?: (slot: object) => boolean,
 * }} where
 *   `keepEmpty` — оставить ли плитку, на которой не нашлось ни мода, ни установки мастерской (её показывает отметка о работе):
 *   плитка «Прочего», что есть и на полке графики, работу показывает там — второй раз её не повторяют
 * @returns {object[]}
 */
export function rowsOfTiles(
  slots,
  {
    sectionId,
    slotIdsIn,
    workshopModIndex,
    installUnits = EMPTY,
    carried = null,
    keepEmpty = () => true,
  },
) {
  return slots.flatMap((slot) => {
    const { rows, skipped } = standingOnTile({
      sectionId,
      slotIds: slotIdsIn(sectionId, slot.id),
      modsInSlot: (section, slotId) =>
        workshopModIndex.modsForSlot(section, slotId),
      installedIds: workshopModIndex.installedIdSet,
      units: installUnits,
      carried,
    });
    if (!rows.length) return skipped || !keepEmpty(slot) ? [] : [slot];
    if (rows.length === 1 && !skipped) return [slot];
    return rows.map((row) => ({
      ...slot,
      rowKey: `${slot.id}::${row.key}`,
      focus: row,
    }));
  });
}

/**
 * Установки строки для корзины: у виртуальной плитки — только её вещь, у обычной — `null`
 * (корзина берёт всё, что стоит на плитке, как и прежде).
 */
export const unitsOfRow = (slot) => (slot?.focus ? slot.focus.units : null);
