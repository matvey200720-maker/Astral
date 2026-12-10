/*
 * Руки на месте заменёнки (10.12.2026, к 1.0.31, жалоба владельца «пропали руки»). Сравнивает торс игры под местом (`shape.hides` строк игры, `game-clothing-items.js`) с рукавом вещи
 * (размах по GLB витрины, `model-reach.js`).
 *
 * Окно «Установить» плохие места не показывает с 1.0.30 (`useClothingTargets`), место по умолчанию их пропускает (`default-targets.js`). Здесь — то, чего окно не видело:
 * - заменёнки, поставленные до 1.0.30 (карточка мода, «Библиотека»);
 * - повтор установки с сохранённым выбором (сборки, «Загрузки»);
 * - места, торс которых игра не описала.
 */

import { useEffect, useMemo, useState } from "react";
import { BARE_TOLERANCE, bareArm, torsoFit } from "@modovik/clothing/torso-fit";
import { modelReachOf } from "./model-reach.js";
import { useGameRows } from "./useGameClothing.js";

const TOP = "jbib";
/* Самый длинный торс игры прячет руку до 0,6 м (перепись `game-torsos.json`, оба пола). Рукав, который доходит до него с допуском, руку не потеряет ни на каком месте. */
export const LONGEST_HIDES = 0.6;

/* Ключ места: вид|папка|номер, как у кроя в `game-clothing-items.js`. Папка с полом, так что пол в ключе уже есть. */
const keyOf = (place) =>
  [
    String(place?.component || ""),
    String(place?.folder || "").toLowerCase(),
    Number(place?.drawable),
  ].join("|");

const indexes = new WeakMap();

/** Торс игры по месту: `Map(вид|папка|номер → hides)`, только верхи с прочитанным торсом; `null` — игра не прочитана. Строки — ответ Desktop целиком. */
export function torsoIndex(rows) {
  if (!Array.isArray(rows) || !rows.length) return null;
  let index = indexes.get(rows);
  if (!index) {
    index = new Map();
    for (const row of rows)
      if (row?.component === TOP && Number.isFinite(row.shape?.hides))
        index.set(keyOf(row), row.shape.hides);
    indexes.set(rows, index);
  }
  return index;
}

/**
 * Руки вещи с рукавом `reach` (м) на месте `place` (`{ component, folder, drawable }`): `{ verdict, bare }`.
 * - `"cut"` — торс игры закрывает руку дальше рукава, в игре пропадут предплечья; `bare` — голая полоса, м.
 * - `"unknown"` — торс места игра не описала, а рукав короче самого длинного торса.
 * - `"ok"` — рука закрыта.
 * `null` — не верх, игра не прочитана или размаха нет.
 */
export function armsAt(place, reach, rows) {
  if (place?.component !== TOP || !Number.isFinite(reach) || reach <= 0)
    return null;
  const index = torsoIndex(rows);
  if (!index) return null;
  const hides = index.get(keyOf(place));
  const source = { reach };
  if (!Number.isFinite(hides))
    return reach < LONGEST_HIDES - BARE_TOLERANCE
      ? { verdict: "unknown", bare: null }
      : { verdict: "ok", bare: 0 };
  const bare = bareArm(source, { hides });
  return torsoFit(source, { hides }) === "no"
    ? { verdict: "cut", bare }
    : { verdict: "ok", bare };
}

/** Голая полоса в сантиметрах для строки: не меньше 1. */
export const bareCentimetres = (bare) =>
  Math.max(1, Math.round((Number(bare) || 0) * 100));

/**
 * Руки у поставленных заменёнок: `Map(id записи → { verdict, bare })`, только для тех, о ком есть что сказать.
 * `placed` — записи `clothing-placements.js` (`id`, `game`, `catalogModId`); `modelOf(catalogModId)` — адрес GLB витрины мода или пусто.
 * Игру и модели читает, только если среди записей есть верх.
 */
export function usePlacedArms(placed = [], modelOf = () => "") {
  const tops = useMemo(
    () =>
      placed
        .filter((entry) => entry?.game?.component === TOP)
        .map((entry) => ({
          id: entry.id,
          game: entry.game,
          model: String(modelOf(entry.catalogModId) || ""),
        }))
        .filter((entry) => entry.model),
    [placed, modelOf],
  );
  const game = useGameRows(tops.length > 0);
  const modelsKey = [...new Set(tops.map((entry) => entry.model))].join("\n");
  const [reaches, setReaches] = useState(() => new Map());
  useEffect(() => {
    const models = modelsKey ? modelsKey.split("\n") : [];
    if (!models.length) return undefined;
    let alive = true;
    Promise.all(
      models.map((url) => modelReachOf(url).then((reach) => [url, reach])),
    ).then((pairs) => {
      if (alive) setReaches(new Map(pairs));
    });
    return () => {
      alive = false;
    };
  }, [modelsKey]);
  return useMemo(() => {
    const out = new Map();
    if (!game.ready || !game.rows) return out;
    for (const entry of tops) {
      const arms = armsAt(entry.game, reaches.get(entry.model), game.rows);
      if (arms && arms.verdict !== "ok") out.set(entry.id, arms);
    }
    return out;
  }, [tops, reaches, game]);
}

/**
 * Руки после установки (слова итога, `install-words.js`): по выбранным местам и модели мода. `[{ verdict, bare, item }]` — только места, о которых есть что сказать.
 * `targets` — места выбора (`clothingChoice.targets`), `model` — GLB витрины мода, `rows` — строки игры.
 */
export async function armsOfChoice(targets = [], model = "", rows = null) {
  const tops = (Array.isArray(targets) ? targets : []).filter(
    (target) => target?.component === TOP,
  );
  if (!tops.length || !model || !rows) return [];
  const reach = await modelReachOf(model).catch(() => null);
  return tops
    .map((target) => ({
      ...armsAt(target, reach, rows),
      item: String(target.name || ""),
    }))
    .filter((entry) => entry.verdict === "cut" || entry.verdict === "unknown");
}
