/*
 * Что именно сняла «Библиотека» — строкой журнала (09.12.2026).
 *
 * Общая запись «library-remove: готово за N с» не называет ни работу, ни
 * архивы: по журналу человека нельзя было сказать, что из игры ушло, а что
 * осталось (разбор падения GTA 5 RP). Строка ниже называет каждую вещь —
 * по семейству папки патча и по набору из id мода движка — и архивы, в
 * которых лежали слои снятых модов (по состоянию движка ДО снятия).
 * Только имена работ, id и относительные цели архивов: ни путей, ни людей.
 */

/* Семейство папки патча → работа. */
const FAMILY_LABELS = Object.freeze({
  "minimap-patches": "Мини-карта",
  "astral-minimap-patches": "Мини-карта",
  "reticle-patches": "Прицел",
  "astral-reticle-patches": "Прицел",
  "timecycle-patches": "Небо",
  "kill-effect-patches": "Килл-эффект",
  "screen-hit-patches": "Эффекты попадания на экране",
  "target-hp-patches": "Полоска HP",
  "group-marker-patches": "Групповые метки",
  "wheel-smoke-patches": "Настройка автомобиля",
  "lamp-studio-patches": "Фонари",
  "tree-leaves-patches": "Листопад",
  "ptfx-patches": "Эффекты",
  "water-patches": "Вода",
  "vegetation-patches": "Растительность",
  "optimizer-patches": "Оптимизация",
  "blip-icon-patches": "Значки карты",
  "gps-patches": "Метки и GPS",
  "snow-ground-patches": "Снег на земле",
});

/* Набор в id мода (`local-legacy-<набор>-<хэш>`) → работа. */
const SET_LABELS = Object.freeze({
  arenas: "Арены",
  arena: "Арена",
  "interior-set": "Интерьеры (набор арены)",
  arenamod: "Правки мода арены",
  airships: "Дирижабли",
  servint: "Интерьеры серверов",
  projint: "Интерьеры проектов",
  majint: "Интерьеры Majestic RP",
  "tree-package": "Деревья (пакет гирлянд и листопада)",
  zones: "Зоны",
  factory: "Завод",
  hangar: "Ангар",
  mapping: "Маппинг",
  water: "Вода",
  megamall: "Мегамолл",
  youtool: "Ашан / Икея",
  vinewood: "Вайнвуд",
  busstops: "Остановки",
  mslzones: "Зоны MSL",
  floatlogo: "Парящий логотип",
  shops: "Магазины",
  billboards: "Билборды",
  captzones: "Зоны капта",
  schedule: "Расписание",
  flags: "Флаги",
  atms: "Банкоматы",
  roads: "Дороги",
  vegetation: "Растительность",
  fonts: "Шрифты",
  animals: "Животные",
  textures: "Ступень текстур",
  opt: "Оптимизация",
  "opt-set": "Оптимизация",
  climbs: "Залазы",
  "lamp-lights": "Свет фонарей",
  wallbang: "Прострелы",
  "world-map": "Большая карта",
  "map-pack": "Пакет карты",
  "sky-rainbow": "Радуга",
  drawdist: "Дальность прорисовки",
  interior: "Интерьер",
});

const ACTION_WORDS = Object.freeze({
  remove: "снято",
  missing: "уже не стояло",
  forget: "ушло из игры раньше, запись убрана",
  squashed: "слито с новой версией",
  kept: "оставлено",
  blocked: "не снято",
});

const cut = (value, limit = 120) => String(value ?? "").slice(0, limit);
/* Целей архива путём быть не должно, но имя профиля в журнал не попадёт ни при каких данных. */
const safe = (value) =>
  cut(value, 160).replace(/(?:[A-Za-z]:[\\/]|\\\\)[^\s"'<>|*?]*/g, "<путь>");

/** Набор из id мода движка (`local-legacy-<набор>-<хэш>`); пусто — не наш слой. */
export function modSetOf(modId) {
  return (
    /^local-legacy-([a-z]+(?:-[a-z]+)*)-[a-f0-9]{8,16}$/i
      .exec(String(modId || ""))?.[1]
      ?.toLowerCase() || ""
  );
}

/** Название работы по моду движка; мод каталога называется по id. */
export function workLabelOfMod(modId) {
  const set = modSetOf(modId);
  return SET_LABELS[set] || (set ? `Работа «${cut(set, 40)}»` : "Мод каталога");
}

/** Название работы по папке патча точки отката: `…/<семейство>/<uuid>`. */
export function workLabelOfPatch(patch) {
  const parts = String(patch || "")
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean);
  const family = (
    parts.length >= 2 ? parts[parts.length - 2] : ""
  ).toLowerCase();
  return FAMILY_LABELS[family] || "Работа мастерской";
}

/**
 * Какие архивы затрагивает каждый мод: `{ modId → [цель архива…] }` по состоянию
 * движка (цель — относительная, как её хранит движок: `update/update.rpf`).
 */
export function archivesByMod(target) {
  const byMod = new Map();
  for (const [archive, state] of Object.entries(target?.archives || {}))
    for (const record of Object.values(state?.entries || {}))
      for (const layer of record?.layers || []) {
        const modId = layer?.modId;
        if (!modId) continue;
        if (!byMod.has(modId)) byMod.set(modId, new Set());
        byMod.get(modId).add(archive);
      }
  return Object.fromEntries(
    [...byMod].map(([modId, archives]) => [modId, [...archives].sort()]),
  );
}

/**
 * Строки журнала о том, что снято: работа, мод, точка и архивы. Ничего не снималось — пустой список.
 * Рядом пишется строка `removalSummaryLog` (`library-removal.js`: номера работ и пакетов по действиям) — эта дополняет её названиями работ и архивами.
 *
 * @param {object} result ответ `removeLibraryItems`
 * @param {{ archivesOfMod?: Record<string, string[]> }} [before] архивы модов до снятия (`archivesByMod`)
 * @returns {Array<{ level: "info", source: "install", message: string }>}
 */
export function removalDetailLog(result, { archivesOfMod = {} } = {}) {
  const parts = [];
  for (const item of result?.natives || []) {
    const action = ACTION_WORDS[item?.action] || cut(item?.action, 24);
    const point = cut(item?.resolvedId || item?.restorePointId || "?", 48);
    const reason =
      item?.action === "blocked" && item?.reason
        ? `: ${cut(item.reason, 40)}`
        : "";
    /* Точка нативного хоста правит update.rpf: другие архивы такую точку блокируют (`other-archives`). */
    parts.push(
      `${workLabelOfPatch(item?.patch)} (точка ${point}, update/update.rpf) — ${action}${reason}`,
    );
  }
  for (const item of result?.mods || []) {
    const action = ACTION_WORDS[item?.action] || cut(item?.action, 24);
    const modId = cut(item?.modId || "?", 120);
    const archives = (archivesOfMod[item?.modId] || []).map(safe);
    const where = archives.length ? `; архивы: ${archives.join(", ")}` : "";
    parts.push(
      `${workLabelOfMod(item?.modId)} (мод ${modId}${where}) — ${action}`,
    );
  }
  if (!parts.length) return [];
  return [
    {
      level: "info",
      source: "install",
      message: `удаление из библиотеки, подробно: ${parts.join("; ")}`,
    },
  ];
}
