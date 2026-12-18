import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { isPlayerCoreLayer } from "@modovik/tracer-contract";
import { BLOOD_ROUTING_STRATEGY, hasBloodPlaces, joinBloodPlaces } from "@modovik/bloodfx";
import { appLog } from "./app-log.js";

/*
 * Работа мастерской снята — спорные места становятся штатными (решение владельца 16.12.2026).
 *
 * Слова владельца: «если человек скачал редукс потом поставил на него свои эффекты и потом удалил свои эффекты то они должны просто стать обычными»;
 * на пример «редукс с розовой кровью → в мастерской своя зелёная → удалил свою» выбрано: обычная кровь игры, редукс остаётся установлен, но кровь у
 * него уже не его. Значит: место, где снятая работа лежала поверх слоя каталога, слой больше не кладёт — отметка `yielded` на слое в состоянии
 * движка; сборка пропускает отмеченное (`bloodfx-composer.js`, `ptfx-player-core.js: laterTextureLayers`), в основе там штатное. Отметка живёт на
 * объекте слоя: переустановка или обновление мода кладут новый слой (`stage-package.js`) — и место снова его. Слой без отметки — как раньше.
 *
 *   • кровь — клетки «кость × класс» и поля записей, где в bloodfx.dat работы не то, что кладут слои (`bloodPlacesTakenByWork`);
 *   • листы ядра игрока — листы, которые мастерская красила (`ptfx-originals.js`): покраска лежала поверх листа карточки.
 *
 * Пара «редукс — редукс» (поставленный позже снят) здесь не меняется: там по-прежнему возвращается ранний.
 */

export const UPDATE_ARCHIVE = "update/update.rpf";
const BLOODFX = "common/data/effects/bloodfx.dat";
const TEXTURE = "ypt-texture-layer-v1";

const clean = (target) => String(target || "").replaceAll("\\", "/").replace(/^update:\//i, "").toLowerCase();

/* Что пишет работа: записи манифеста патча и где лежат их файлы. */
async function workActions(patch) {
  try {
    const manifest = JSON.parse(await fs.readFile(path.join(patch, "manifest.json"), "utf8"));
    return (Array.isArray(manifest?.Actions) ? manifest.Actions : []).map((action) => ({
      entry: clean(action?.TargetPath),
      source: path.join(patch, String(action?.SourcePath || "")),
    }));
  } catch {
    return [];
  }
}

const entryOf = (entries, name) => Object.entries(entries || {}).find(([key]) => key.toLowerCase() === name);

/** Записи, которые работы правят так, что снятие отнимает места у слоёв: кровь и ядро игрока. */
export async function yieldingTargets(patches) {
  const found = new Set();
  for (const patch of patches || [])
    for (const { entry } of await workActions(patch)) {
      if (entry === BLOODFX) found.add("blood");
      if (/(^|\/)core\.ypt$/.test(entry)) found.add("core");
    }
  return found;
}

/**
 * Отметить на слоях `target` места, отнятые снятыми работами `patches` (папки патчей). Меняет `target` на месте; отдаёт, что отмечено:
 * `{ blood: { modId: места }, sheets: { modId: [листы] } }` или `null`, если ничего.
 */
export async function yieldToRemovedWorks({ target, patches: given, stateDir, gameRoot, kinds = null, tools = {} }) {
  /* `kinds` — какие записи отнимать («blood», «core»): правку, которую в игре держит другая оставшаяся работа, не отнимают. */
  const wants = (kind) => !kinds || kinds.includes(kind);
  const entries = target?.archives?.[UPDATE_ARCHIVE]?.entries;
  if (!entries || !given?.length) return null;
  const marked = { blood: {}, sheets: {} };
  /* Места, названные прямо (`{ blood, sheets }`, «выключил свои и применил», `workshopOffYield`), — без чтения патчей. */
  for (const spec of given.filter((item) => item && typeof item === "object")) await markNamed({ entries, spec, marked });
  const patches = given.filter((item) => typeof item === "string");

  /* Кровь: файл, который записала снятая работа (верхняя из снятых — последняя в списке). */
  let workText = null;
  let core = false;
  for (const patch of patches)
    for (const action of await workActions(patch)) {
      if (action.entry === BLOODFX) workText = await fs.readFile(action.source, "utf8").catch(() => workText);
      if (/(^|\/)core\.ypt$/.test(action.entry)) core = true;
    }
  const blood = entryOf(entries, BLOODFX)?.[1];
  const bloodLayers = (blood?.layers || []).filter((layer) => layer.merge?.strategy === BLOOD_ROUTING_STRATEGY);
  if (wants("blood") && workText && bloodLayers.length) {
    try {
      const baseText = await readBaseBlood({ target, gameRoot, tools });
      const { bloodPlacesTakenByWork } = await import("./bloodfx-composer.js");
      const taken = await bloodPlacesTakenByWork({ layers: bloodLayers, workText, baseText });
      for (const layer of bloodLayers) {
        const places = taken.get(layer.modId);
        if (!places) continue;
        layer.yielded = joinBloodPlaces(layer.yielded, places);
        marked.blood[layer.modId] = places;
      }
    } catch (error) {
      /* Основу не прочитать — места не отмечаются: кровь остаётся, как была до этой правки (редукса), а не теряется вся. */
      appLog.record({ level: "warn", source: "install", message: `снятие работы мастерской: места крови у редуксов не отмечены — ${error?.message || error}` });
    }
  }

  /* Листы ядра игрока, которые красила мастерская: покраска лежала поверх листа карточки. */
  if (wants("core") && core) {
    const sheets = [];
    for (const record of Object.values(entries))
      for (const layer of record?.layers || [])
        if (layer.merge?.strategy === TEXTURE && isPlayerCoreLayer(layer.merge) && layer.yielded?.texture !== true) sheets.push(layer);
    if (sheets.length) {
      const openOriginals = tools.originals ?? (await import("./ptfx-originals.js")).openOriginals;
      const store = await openOriginals(stateDir, gameRoot);
      const painted = new Set(
        store
          .describe(sheets.map((layer) => layer.merge.texture))
          .filter((item) => item.settings)
          .map((item) => item.name),
      );
      for (const layer of sheets) {
        const name = String(layer.merge.texture).toLowerCase();
        if (!painted.has(name)) continue;
        layer.yielded = { ...(layer.yielded || {}), texture: true };
        (marked.sheets[layer.modId] ??= []).push(name);
      }
    }
  }
  return Object.keys(marked.blood).length || Object.keys(marked.sheets).length ? marked : null;
}

const playerSheets = (entries) =>
  Object.values(entries).flatMap((record) =>
    (record?.layers || []).filter((layer) => layer.merge?.strategy === TEXTURE && isPlayerCoreLayer(layer.merge) && layer.yielded?.texture !== true),
  );

/* Отметить названные места: кровь — пересечение с местами правки слоя (и уже отнятыми); листы — по имени. */
async function markNamed({ entries, spec, marked }) {
  const layers = (entryOf(entries, BLOODFX)?.[1]?.layers || []).filter((layer) => layer.merge?.strategy === BLOOD_ROUTING_STRATEGY);
  if (spec.blood && layers.length) {
    const { bloodPlacesOfLayers } = await import("./bloodfx-composer.js");
    const own = await bloodPlacesOfLayers(layers);
    layers.forEach((layer, index) => {
      const lost = intersect(own[index], spec.blood);
      if (!hasBloodPlaces(lost)) return;
      layer.yielded = joinBloodPlaces(layer.yielded, lost);
      marked.blood[layer.modId] = joinBloodPlaces(marked.blood[layer.modId], lost);
    });
  }
  const names = new Set((spec.sheets || []).map((name) => String(name).toLowerCase()));
  for (const layer of names.size ? playerSheets(entries) : []) {
    const name = String(layer.merge.texture).toLowerCase();
    if (!names.has(name)) continue;
    layer.yielded = { ...(layer.yielded || {}), texture: true };
    (marked.sheets[layer.modId] ??= []).push(name);
  }
}

const intersect = (own, picked) => ({
  routes: (own?.routes || []).filter((key) => (picked?.routes || []).includes(key)),
  effects: Object.fromEntries(
    Object.entries(own?.effects || {})
      .map(([key, fields]) => [key, fields.filter((field) => (picked?.effects?.[key] || []).includes(field))])
      .filter(([, fields]) => fields.length),
  ),
});

/*
 * Места журнала правки bloodfx.dat мастерской (`bloodJournal`: `{ routes, effects: [{ section, id, changes }] }`). Клетка, уведённая маршрутом с записи
 * X на запись Y (стенд стака S1: дробовик 108 → 105), отнимает и у X те поля, что мастерская правит на Y: попадание на этой клетке было её.
 */
export const journalPlaces = (journal) => {
  const effects = new Map((journal?.effects || []).map((effect) => [`${effect.section}/${effect.id}`, new Set(Object.keys(effect.changes || {}))]));
  for (const route of journal?.routes || []) {
    const from = String(route?.previous ?? "");
    const to = String(route?.entry ?? "");
    if (!from || !to || from === to) continue;
    for (const [key, fields] of [...effects]) {
      const cut = key.lastIndexOf("/");
      if (key.slice(cut + 1) !== to) continue;
      const moved = `${key.slice(0, cut)}/${from}`;
      if (!effects.has(moved)) effects.set(moved, new Set());
      for (const field of fields) effects.get(moved).add(field);
    }
  }
  return {
    routes: (journal?.routes || []).map((route) => `${route.table}/${route.bodyPart}/${route.weaponClass}`),
    effects: Object.fromEntries([...effects].map(([key, fields]) => [key, [...fields].sort()])),
  };
};

/*
 * «Выключил свои попадания и применил» (решение владельца 16.12.2026, «удалил свои эффекты → стало обычным»): мастерская вернула по журналу то, что
 * было под её правкой, — значения редукса. Места, которые эта установка вернула (были в прежнем журнале, нет в новом), и листы, с которых снята покраска
 * (`environmentRestored`), у слоёв каталога отнимаются, и движок одной пересборкой кладёт там штатное. Места, которые мастерская держит и дальше,
 * отнимаются тоже: иначе пересборка положила бы редукс поверх её правки (видно игроку то же — правка мастерской; снимет её — станет штатное).
 * Ничего не вернула или под местами нет слоёв каталога — `null`, пересборки нет. При `removeAll` («убрать совсем») места не отнимаются.
 */
export async function workshopOffYield({ gameRoot, stateDir, previousBlood, bloodJournal, environmentRestored = [], removeAll = false, assertRuntimeSafety, tools = {} }) {
  /* «Убрать эффекты попаданий совсем» — намеренное «никакой крови», не «выключил свои»: места не отнимаются. */
  if (removeAll) return null;
  const before = journalPlaces(previousBlood);
  const after = journalPlaces(bloodJournal);
  const returned = {
    routes: before.routes.filter((key) => !after.routes.includes(key)),
    effects: Object.fromEntries(
      Object.entries(before.effects)
        .map(([key, fields]) => [key, fields.filter((field) => !(after.effects[key] || []).includes(field))])
        .filter(([, fields]) => fields.length),
    ),
  };
  if (!hasBloodPlaces(returned) && !environmentRestored.length) return null;
  const inspect = tools.inspectProfile ?? (await import("@modovik/install-engine")).inspectProfile;
  const profile = await inspect({ stateDir });
  const wanted = path.resolve(String(gameRoot)).toLowerCase();
  const found = Object.entries(profile?.targets || {}).find(([, item]) => item?.gameRoot && path.resolve(item.gameRoot).toLowerCase() === wanted);
  if (!found) return null;
  const [targetId, target] = found;
  const spec = { blood: joinBloodPlaces(before, after), sheets: environmentRestored };
  /* Пробная отметка на копии: есть ли что отнимать, — без неё пересборка не нужна. */
  const probe = JSON.parse(JSON.stringify(target));
  const marked = { blood: {}, sheets: {} };
  await markNamed({ entries: probe?.archives?.[UPDATE_ARCHIVE]?.entries || {}, spec: { blood: returned, sheets: environmentRestored }, marked });
  if (!Object.keys(marked.blood).length && !Object.keys(marked.sheets).length) return null;
  const provision = tools.provision ?? (await import("./astral-layer-provisioner.js")).provisionAstralLayer;
  try {
    await provision({ gameRoot, targetId, edition: target.edition || "Legacy", stateDir, assertRuntimeSafety, yieldTo: [spec] });
  } catch (error) {
    /* Правка мастерской уже в игре; не вышла пересборка — места остаются у редукса до следующей подготовки, установка не ошибка. */
    appLog.record({ level: "warn", source: "install", message: `выключение своих эффектов: места редуксов не стали штатными — ${error?.message || error}` });
    return null;
  }
  return marked;
}

/* bloodfx.dat основы движка (игра без слоёв): по нему видно, что кладут слои. */
async function readBaseBlood({ target, gameRoot, tools }) {
  const base = target?.resources?.[UPDATE_ARCHIVE]?.compositionBase?.path;
  if (!base) throw new Error("нет основы update.rpf");
  /* Основа хранится кусками (`chunk-store.js`): перед чтением её собирают в файл. */
  const ensure = tools.ensureStoredFile ?? (await import("@modovik/install-engine/chunk-store.js")).ensureStoredFile;
  await ensure(base);
  const extract = tools.extract ?? (await import("./rpf-composer.js")).extractRpfEntry;
  const output = path.join(os.tmpdir(), `astral-yield-${randomUUID()}.dat`);
  try {
    await extract({ archivePath: base, entry: BLOODFX, output, archiveTarget: UPDATE_ARCHIVE, edition: target.edition, gameRoot });
    return await fs.readFile(output, "utf8");
  } finally {
    await fs.rm(output, { force: true }).catch(() => {});
  }
}
