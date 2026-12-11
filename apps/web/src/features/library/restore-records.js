/*
 * Записи установок, которых в окне нет, а в игре работа стоит (09.12.2026).
 *
 * «Библиотека» показывает работы мастерской по записям окна (`astral.<вид>.
 * install.v1`). Запись пропадает вместе с хранилищем окна (чистая установка
 * Astral поверх старой игры, другой профиль, сброс кэша), а работа в игре
 * остаётся: «Деревья» и «Интерьеры серверов» вдобавок раньше не писали запись
 * в реестр полки совсем. Человек видел пустую «Библиотеку» и не мог снять то,
 * что лежит в его игре.
 *
 * Следы работы — у главного процесса: точки отката нативного хоста
 * (`native.items`: патч с папкой семейства и состояние в стопке) и моды
 * движка (`engine.mods`: id вида `local-legacy-<набор>-<хэш>`). По ним запись
 * восстанавливается в том виде, в каком её пишет установка, — и корзина
 * снимает работу тем же откатом, что кнопка редактора.
 *
 * Восстанавливается только то, чего окно не знает: запись, уже стоящую под
 * ключом, и точку или мод, на которые уже смотрит чья-то запись, не трогаем.
 * Неоднозначное (два мода одного набора) не угадываем.
 */
import {
  STUDIO_TRACE_RECORDS,
  WORKSHOP_RECORD_KEYS,
} from "../../workshop-library.js";
import { WORKSHOP_STORAGE_KEY as PROJECTS_KEY } from "../../components/desktop/workshop/workshop-project/constants.js";
import { announceInstallRecordsChanged } from "./install-records-event.js";

/* Семейства точек мини-карты студии (`<кэш>/minimap-patches/<id>`; прежнее имя — с `astral-`). */
export const MINIMAP_TRACE_FAMILIES = Object.freeze([
  "minimap-patches",
  "astral-minimap-patches",
]);

/* Мод большой карты студии: `local-legacy-world-map-<12 hex>`, слот у карты один. */
const WORLD_MAP_MOD = /^local-legacy-world-map-[a-f0-9]{12}$/;

/* Семейство папки патча → слот записи. Только семейства одного редактора:
   те, что делят точки между редакторами (таймцикл, эффекты), не угадываются. */
export const NATIVE_FAMILY_SLOTS = Object.freeze({
  "tree-leaves-patches": "trees",
  "blip-icon-patches": "blip-icons",
  "wheel-smoke-patches": "wheel-smoke",
  "target-hp-patches": "target-hp",
  "group-marker-patches": "group-markers",
  "screen-hit-patches": "screen-hits",
  "gps-patches": "blips",
});

/* Набор в id мода движка (`local-legacy-<набор>-<12 hex>`) → слот записи. Моды, у которых одна запись держит несколько id (дороги и растительность: несущая, контейнер и сама работа), сюда не входят: их записи ставит установка. */
export const MOD_SET_SLOTS = Object.freeze({
  arenas: "arenas",
  airships: "airships",
  servint: "server-interiors",
  projint: "projectinteriors",
  majint: "majestic-interiors",
  zones: "forbidden-zones",
  factory: "factory",
  hangar: "hangar",
  mapping: "mapping",
  water: "water",
  megamall: "mega-mall",
  youtool: "ashan",
  vinewood: "vinewood",
  busstops: "busstops",
  mslzones: "msl-zones",
  floatlogo: "float-logo",
  shops: "shops",
  billboards: "billboards",
  captzones: "capt-zones",
  schedule: "schedule",
  flags: "flags",
  atms: "atms",
  fonts: "fonts",
  animals: "animals",
  "tree-package": "trees",
});

const MOD_ID = /^local-legacy-([a-z]+(?:-[a-z]+)*)-[a-f0-9]{12}$/;
const IN_GAME_STATES = new Set(["applied", "buried"]);

const text = (value) => (typeof value === "string" ? value.trim() : "");
const normalizedPath = (value) => text(value).replace(/\\/g, "/").toLowerCase();

/** Имя папки семейства патча: `…/<семейство>/<uuid>` → `<семейство>`. */
export function patchFamilyOf(patch) {
  const parts = normalizedPath(patch).split("/").filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 2] : "";
}

function readRecords(storage) {
  const known = { points: new Set(), patches: new Set(), mods: new Set() };
  const byKey = new Map();
  for (const key of new Set(Object.values(WORKSHOP_RECORD_KEYS))) {
    let record = null;
    try {
      record = JSON.parse(storage.getItem(key) || "null");
    } catch {
      record = null;
    }
    if (!record || typeof record !== "object") continue;
    byKey.set(key, record);
    if (text(record.restorePointId))
      known.points.add(text(record.restorePointId));
    if (text(record.patch)) known.patches.add(normalizedPath(record.patch));
    if (text(record.layerModId)) known.mods.add(text(record.layerModId));
    if (text(record.modId)) known.mods.add(text(record.modId));
  }
  return { known, byKey };
}

/* Точки, патчи и моды, на которые смотрят действующие установки проектов студии. */
function readProjectTraces(storage) {
  const known = { points: new Set(), patches: new Set(), mods: new Set() };
  let projects = null;
  try {
    projects = JSON.parse(storage.getItem(PROJECTS_KEY) || "null");
  } catch {
    projects = null;
  }
  for (const project of Array.isArray(projects) ? projects : []) {
    for (const installation of Array.isArray(project?.installations)
      ? project.installations
      : []) {
      if (installation?.status !== "active") continue;
      if (text(installation.restorePointId))
        known.points.add(text(installation.restorePointId));
      if (text(installation.patch))
        known.patches.add(normalizedPath(installation.patch));
      if (text(installation.modId)) known.mods.add(text(installation.modId));
    }
  }
  return known;
}

function readJsonRecord(storage, key) {
  try {
    const record = JSON.parse(storage.getItem(key) || "null");
    return record && typeof record === "object" ? record : null;
  } catch {
    return null;
  }
}

/*
 * Мини-карта и большая карта по следам в игре (11.12.2026,
 * `workshop-library.js: STUDIO_TRACE_RECORDS`). Их установка живёт в проекте
 * студии, и запись слота восстановить некуда: след ложится под свой ключ и
 * пересчитывается каждым проходом — точка или мод ушли из игры или их
 * узнала работа, и след стирается, чтобы на полке не висело снятое.
 *
 * Возвращает `[{ moduleId, key, record }]` — что положить под ключ
 * (`record: null` — стереть); пусто — менять нечего или ответа о стопке нет.
 */
export function studioTraceChanges(storage, status) {
  if (!storage || !status || typeof status !== "object") return [];
  if (status.status !== "intact") return [];
  const own = readRecords(storage).known;
  const projects = readProjectTraces(storage);
  const knownPoint = (id) => own.points.has(id) || projects.points.has(id);
  const knownPatch = (patch) =>
    own.patches.has(patch) || projects.patches.has(patch);
  const knownMod = (id) => own.mods.has(id) || projects.mods.has(id);
  const changes = [];
  const settle = (moduleId, next) => {
    const { key, kind } = STUDIO_TRACE_RECORDS[moduleId];
    const current = readJsonRecord(storage, key);
    if (!next) {
      if (current) changes.push({ moduleId, key, record: null });
      return;
    }
    const same =
      current &&
      text(current.restorePointId) === text(next.restorePointId) &&
      text(current.modId) === text(next.modId);
    if (same) return;
    changes.push({
      moduleId,
      key,
      record: { ...next, kind, restoredFromGame: true },
    });
  };

  /* Мини-карта: последняя стоящая в игре точка её семейства, о которой не знает ни одна запись. */
  if (Array.isArray(status.native?.items)) {
    const point = status.native.items
      .filter(
        (item) =>
          MINIMAP_TRACE_FAMILIES.includes(patchFamilyOf(item?.patch)) &&
          IN_GAME_STATES.has(item?.state) &&
          text(item.id) &&
          !knownPoint(text(item.id)) &&
          !knownPatch(normalizedPath(item.patch)),
      )
      .at(-1);
    settle(
      "minimap",
      point
        ? {
            restorePointId: text(point.id),
            patch: text(point.patch),
            installedAt: text(point.createdAt),
          }
        : null,
    );
  }

  /* Большая карта: один мод студии, о котором не знает ни одна запись; два — не угадываем. */
  if (Array.isArray(status.engine?.mods)) {
    const mods = status.engine.mods
      .map(text)
      .filter((id) => WORLD_MAP_MOD.test(id) && !knownMod(id));
    settle(
      "world-map",
      mods.length === 1 ? { modId: mods[0], installedAt: "" } : null,
    );
  }
  return changes;
}

/**
 * Что в игре стоит по следам, а записи у окна нет: `[{ slot, key, record }]`.
 *
 * @param {Storage} storage
 * @param {{ native?: { items?: object[] }, engine?: { mods?: string[] } }} status ответ `getLibraryStatus`
 */
export function missingWorkshopRecords(storage, status) {
  if (!storage || !status || typeof status !== "object") return [];
  /* Только когда архив игры тот, что оставил Astral: после проверки файлов в Steam движок ещё помнит свои слои, а в игре их уже нет. */
  if (status.status !== "intact") return [];
  const { known, byKey } = readRecords(storage);
  const found = new Map();
  const claim = (slot) => {
    const key = WORKSHOP_RECORD_KEYS[slot];
    if (!key || byKey.has(key)) return null;
    if (!found.has(slot)) found.set(slot, { slot, key, record: {} });
    return found.get(slot).record;
  };

  /* Точки отката: последняя стоящая в игре точка семейства — запись слота. */
  const items = Array.isArray(status.native?.items) ? status.native.items : [];
  for (const item of items) {
    const slot = NATIVE_FAMILY_SLOTS[patchFamilyOf(item?.patch)];
    if (!slot || !IN_GAME_STATES.has(item?.state)) continue;
    const id = text(item.id);
    if (!id || known.points.has(id)) continue;
    if (known.patches.has(normalizedPath(item.patch))) continue;
    const record = claim(slot);
    if (!record) continue;
    /* Точки идут от старых к новым: позднейшая — её и снимают. */
    Object.assign(record, {
      restorePointId: id,
      patch: text(item.patch),
      installedAt: text(item.createdAt),
    });
  }

  /* Моды движка: один мод набора — запись слота; два — не угадываем. */
  const bySlot = new Map();
  for (const modId of Array.isArray(status.engine?.mods)
    ? status.engine.mods
    : []) {
    const id = text(modId);
    if (!id || known.mods.has(id)) continue;
    const slot = MOD_SET_SLOTS[MOD_ID.exec(id)?.[1]];
    if (!slot) continue;
    bySlot.set(slot, [...(bySlot.get(slot) || []), id]);
  }
  for (const [slot, ids] of bySlot) {
    if (ids.length !== 1) continue;
    const record = claim(slot);
    if (record) record.layerModId = ids[0];
  }

  return [...found.values()]
    .filter(({ record }) => record.restorePointId || record.layerModId)
    .map((entry) => ({
      ...entry,
      record: {
        ...entry.record,
        installedAt: entry.record.installedAt || "",
        restoredFromGame: true,
      },
    }));
}

/**
 * Дописывает записи по следам в игре. Возвращает слоты, чьи записи появились,
 * а у мини-карты и большой карты — и стёрлись (пусто — окно уже знало всё).
 */
export function restoreWorkshopRecords(storage, status) {
  const restored = [];
  for (const { slot, key, record } of missingWorkshopRecords(storage, status)) {
    try {
      storage.setItem(key, JSON.stringify(record));
      restored.push(slot);
    } catch {
      /* приватный режим: запись не сохранить — как и при установке, теряется только память об откате */
    }
  }
  /* Мини-карта и большая карта по следам: слот — первая плитка модуля. */
  for (const { moduleId, key, record } of studioTraceChanges(storage, status)) {
    try {
      if (record) storage.setItem(key, JSON.stringify(record));
      else storage.removeItem(key);
      restored.push(moduleId === "minimap" ? "minimap" : "large-map");
    } catch {
      /* приватный режим — как выше */
    }
  }
  /* Открытый редактор (арена: «Как в игре → Применить» была серой, хотя арена стояла) узнаёт о восстановленной записи. */
  if (restored.length) announceInstallRecordsChanged();
  return restored;
}
