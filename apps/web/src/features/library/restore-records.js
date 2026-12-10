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
import { WORKSHOP_RECORD_KEYS } from "../../workshop-library.js";
import { announceInstallRecordsChanged } from "./install-records-event.js";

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
 * Дописывает записи по следам в игре. Возвращает слоты, чьи записи появились
 * (пусто — окно уже знало всё).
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
  /* Открытый редактор (арена: «Как в игре → Применить» была серой, хотя арена стояла) узнаёт о восстановленной записи. */
  if (restored.length) announceInstallRecordsChanged();
  return restored;
}
