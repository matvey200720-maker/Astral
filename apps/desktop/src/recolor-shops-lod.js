/*
 * «Интерьеры» снаружи: дальняя прорисовка мест (LOD, SLOD) — общая система
 * мастерской (`recolor-lod.js`), как у завода, ангара, арен и зданий.
 *
 * Покрашенная заправка или магазин не возвращаются в штатный облик с сотни
 * метров: цепочка LOD → SLOD1 → SLOD2 → SLOD3 каждого места лежит в описи
 * `resources/recolor-lod/shops.json` (`scripts/refresh-shops-lod.mjs`), а
 * поле облика строится по HD-моделям места на их местах в мире (`hd` описи) —
 * грань берёт облик части по листу, что её рисует (`sheets` описи места).
 * Дальний лист красит только тексели у граней места: соседние дома квартала и
 * чужие места на том же листе остаются как в игре.
 *
 * Облик части вдали — тон её цвета: ровный цвет — с тем же подъёмом тёмного,
 * что вблизи; эффект цвета и отделка (узор, картинка, градиент) — тон их
 * среднего цвета (с сотни метров рисунок листа не различить). Колонки станций
 * и эмблемы на фасадах — не цепочка квартала: их дальние копии свои.
 */

import { readDrawable } from "@modovik/rage-drawable";
import { openResourceWith } from "@modovik/ypt/resource-core";
import { BUILDING_TINT_LIFT } from "@modovik/climb-contract/recolor/buildings";
import {
  colourEffectAt,
  normalizeColourEffect,
} from "@modovik/climb-contract/recolor/colour-effects";
import OUTSIDE_FILES from "@modovik/climb-contract/recolor/inventory/shops-outside-files";
import {
  changedOutsidePlaces,
  outsideLookOf,
} from "@modovik/climb-contract/recolor/shops-outside";
import { buildLodFiles, createLookField } from "./recolor-lod.js";
import { inflateRaw } from "./recolor-sheets.js";

const placeFiles = new Map(
  OUTSIDE_FILES.places.map((place) => [place.id, place]),
);
/* Серый, когда цвет отделки не прочесть: вдали он не режет глаз, как чужой цвет. */
const NEUTRAL = "#8a8a8a";
/* Грани стен и колонн, что смотрят вверх (верх парапета, основания колонн), в поле не идут: земля вокруг не берёт цвет стены. */
const UPWARD_SKIPPED = new Set(["walls"]);

const hex = (bytes) =>
  `#${bytes.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

/* Средний цвет эффекта цвета (радуга, перелив, градиент, линия) по его полосе. */
function effectColour(look) {
  const steps = 16;
  const sum = [0, 0, 0];
  for (let index = 0; index < steps; index += 1)
    colourEffectAt(look, index / (steps - 1)).forEach(
      (value, axis) => (sum[axis] += value),
    );
  return hex(sum.map((value) => value / steps));
}

/* Средний цвет источника отделки — облик дальнего листа. */
function sourceColour(source) {
  const count = source.rgba.length / 4;
  if (!count) return NEUTRAL;
  const sum = [0, 0, 0];
  for (let at = 0; at < source.rgba.length; at += 4)
    for (let axis = 0; axis < 3; axis += 1) sum[axis] += source.rgba[at + axis];
  return hex(sum.map((value) => value / count));
}

/**
 * Операция дальнего листа по облику поверхности места или `null` — «как в
 * игре». `sourceOf(поверхность)` — источник отделки (узор, картинка, градиент).
 */
export function shopLodOp(surface, sourceOf = null) {
  if (!surface || surface.mode === "standard") return null;
  if (surface.mode === "colour") {
    const look = normalizeColourEffect(surface.look);
    return {
      kind: "tint",
      colour: look.mode === "solid" ? look.colour : effectColour(look),
      lift: BUILDING_TINT_LIFT,
    };
  }
  if (surface.mode === "flat")
    return { kind: "tint", colour: normalizeColourEffect(surface.look).colour };
  let colour = NEUTRAL;
  try {
    const source = sourceOf ? sourceOf(surface) : null;
    if (source?.rgba?.length) colour = sourceColour(source);
  } catch {
    /* Отделка не читается — вдали серый; вблизи её сборка скажет сама. */
  }
  return { kind: "tint", colour };
}

/**
 * Уровни описи под тронутые места: цепочка и соседи тех мест, что идут в
 * игру. Чужие места набора (их в описи сотни) не читаются и не правятся.
 */
export function shopLodLevels(lod, changed) {
  const wanted = changed instanceof Set ? changed : new Set(changed);
  const out = [];
  for (const level of lod?.levels || []) {
    const groups = level.groups || [];
    if (!groups.some((group) => wanted.has(group))) continue;
    /* Уровень, что цепочка одного места и сосед другого (`chain` описи — места, у которых он цепочка), для сборки соседа: свои цепочки у него нет. */
    const chain = level.chain || (level.context ? [] : groups);
    const own = chain.some((group) => wanted.has(group));
    out.push(own || level.context ? level : { ...level, context: true });
  }
  return out;
}

/* Имя листа, что рисует поверхность модели (нижний регистр) или пусто. */
function diffuseOf(mesh) {
  const sampler = (mesh.material?.samplers || []).find(
    (item) => item.role === "diffuse" && item.texture,
  );
  return String(
    sampler?.texture || mesh.material?.textures?.diffuse || "",
  ).toLowerCase();
}

async function readModel(game, at) {
  const bytes = await game.read(at).catch(() => null);
  if (!bytes) return null;
  try {
    const kind = String(at).toLowerCase().split(".").pop();
    return (
      readDrawable(openResourceWith(new Uint8Array(bytes), inflateRaw), {
        inflateRaw,
        kind,
      }).drawables[0] || null
    );
  } catch {
    return null;
  }
}

/**
 * Дальние файлы тронутых мест: `{ files, report }` или `null`, когда строить
 * нечего (нет описи, игры или тронутых мест). `outside` — часть работы,
 * `lod` — опись (`readRecolorLod("shops")`), `sourceOf` — источник отделки.
 * `drawableOf(адрес)` — чтение HD-модели, `buildFiles` — сборщик файлов LOD (оба — подмена в тестах).
 */
export async function buildShopOutsideLod(
  outside,
  {
    game,
    lod,
    sourceOf = null,
    drawableOf = null,
    buildFiles = buildLodFiles,
  } = {},
) {
  const changed = new Set(changedOutsidePlaces(outside));
  if (!game || !changed.size || !lod?.hd?.length) return null;
  const levels = shopLodLevels(lod, changed);
  if (!levels.length) return null;

  const ops = [];
  const opIds = new Map();
  const opId = (op) => {
    const key = JSON.stringify(op);
    if (!opIds.has(key)) {
      opIds.set(key, ops.length);
      ops.push(op);
    }
    return opIds.get(key);
  };
  const read = drawableOf || ((at) => readModel(game, at));
  const drawables = new Map();
  const field = createLookField();
  for (const item of lod.hd) {
    if (!changed.has(item.group)) continue;
    const spec = placeFiles.get(item.group);
    const model = spec?.models.find(
      (candidate) => candidate.name === item.model,
    );
    if (!model?.at) continue;
    if (!drawables.has(model.at)) drawables.set(model.at, await read(model.at));
    const drawable = drawables.get(model.at);
    if (!drawable) continue;
    const look = outsideLookOf(outside, item.group);
    const parts = new Map(
      spec.sheets.map((sheet) => [
        String(sheet.name).toLowerCase(),
        sheet.part,
      ]),
    );
    const partOf = (mesh) => parts.get(diffuseOf(mesh)) || null;
    /* Часть, что место не правит, тоже идёт в поле «как в игре»: её грани держат свой тексель за собой. */
    field.addDrawable(
      drawable,
      item.placement,
      (mesh) => {
        const part = partOf(mesh);
        if (
          !part ||
          mesh.material?.alphaMode === "blend" ||
          /decal/.test(String(mesh.material?.shader || ""))
        )
          return null;
        return opId(shopLodOp(look.parts[part], sourceOf));
      },
      null,
      { skipUpward: (mesh) => UPWARD_SKIPPED.has(partOf(mesh)) },
    );
  }
  if (!field.count || !ops.some(Boolean)) return null;
  return buildFiles({ lod: { ...lod, levels }, game, field, ops });
}
