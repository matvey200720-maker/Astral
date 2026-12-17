/*
 * Привязки следа к стволам в мете игрока (`weapons-meta-tracer-patch-v1`, Р2, дополнение 2; 10.11.2026).
 *
 * Редукс несёт свои `weapons.meta` и оружейные меты `dlc_patch`: из них важны три поля у ствола — правило следа (`TracerFx`) и шансы
 * (`TracerFxChanceSP`, `TracerFxChanceMP`). Файл автора целиком в игру не кладётся: он привязан к его версии игры и перетёр бы всё остальное
 * (урон, разброс). Пакет несёт JSON привязок на один файл меты игрока в `update.rpf`, а установщик собирает файл из файла игрока: по имени
 * `WEAPON_*` заменяет эти три поля (`apps/desktop/src/weapons-meta-composer.js`, режим помощника RPF `weapons-meta-tracer-patch`).
 * Снятие пакета — сборка заново без его слоя: прежние значения возвращаются сами.
 *
 * Файл-полезная нагрузка:
 *   { "schema": 1, "bindings": [ { "weapon": "WEAPON_CARBINERIFLE", "tracerFx": "bullet_tracer", "chanceSP": 0.5, "chanceMP": 1 } ] }
 * `tracerFx` пустая строка — след убран (`<TracerFx />`); шанс `null` — шанс ствола не трогается.
 */

export const WEAPONS_META_STRATEGY = "weapons-meta-tracer-patch-v1";
export const WEAPONS_META_SCHEMA = 1;
export const WEAPONS_META_MAX_BINDINGS = 512;
export const WEAPONS_META_MAX_FILES = 128;

/**
 * Файл меты оружия внутри `update.rpf`: `common/data/ai/weapons*.meta` (базовые стволы) или мета пакета дополнения
 * `dlc_patch/<пакет>/common/data/ai/<имя>.meta` (игра берёт её первой, `tracer-weapons.js`). Меты техники в привязках не участвуют.
 */
export const WEAPONS_META_ENTRY = /^(?:common\/data\/ai\/weapons[a-z0-9_]*\.meta|dlc_patch\/[a-z0-9_]{1,64}\/common\/data\/ai\/(?!vehicle)[a-z0-9_]{1,64}\.meta)$/i;

/**
 * Мета бортового оружия дополнения (`vehicleweapons_*.meta`, `vehicleweapon_*.meta`). Обычным привязкам закрыта; нужна только «Трейсерам»
 * правилом автора (§1с): `bullet_tracer_mg` и `bullet_tracer_jet` ядра стреляют у машин и самолётов, и в игре автора их след тоже его.
 */
export const WEAPONS_META_VEHICLE_ENTRY = /^dlc_patch\/[a-z0-9_]{1,64}\/common\/data\/ai\/vehicleweapons?(?:_[a-z0-9_]{1,48})?\.meta$/i;

/**
 * Действие файла привязок: `replace` — мета есть в update.rpf; `upsert` — только у меты пакета дополнения (`dlc_patch/…`), которой в update.rpf
 * нет: основа сборки — файл из dlc.rpf пакета, запись добавляется, снятие её убирает (15.12.2026, `weapons-meta-composer.js: packMetaSource`).
 */
export const weaponsMetaActionAllowed = (action, entry, { vehicles = false } = {}) =>
  (WEAPONS_META_ENTRY.test(String(entry || "")) || (vehicles && WEAPONS_META_VEHICLE_ENTRY.test(String(entry || "")))) &&
  (action === "replace" || (action === "upsert" && /^dlc_patch\//i.test(String(entry))));

const WEAPON_NAME = /^WEAPON_[A-Z0-9_]{1,60}$/;
const RULE_NAME = /^[A-Za-z0-9_]{0,96}$/;
const KEYS = ["weapon", "tracerFx", "chanceSP", "chanceMP"];

function readChance(value, label) {
  if (value === null || value === undefined) return null;
  const number = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(number) || number < 0 || number > 1)
    throw new Error(`Привязки трассеров: ${label} должен быть числом от 0 до 1 или null.`);
  return Math.round(number * 1e6) / 1e6;
}

/*
 * Схема 2 (15.12.2026, «Трейсеры» редукса правилом автора целиком, `docs/PTFX-TRACERS-EFFECTS.md` §1с): вместо привязок или рядом с
 * ними — переименования `renames: [{ from, to }]`. Ствол, который в итоге всех слоёв записи смотрит на правило `from`, ведёт на `to`
 * (клон правила автора в ядре игрока, `astral_own_<6 hex>_bullet_tracer`); шансы не трогаются. Так игра автора: его `bullet_tracer`
 * видят все стволы, что на него смотрят, а не список, угаданный заранее.
 *   { "schema": 2, "renames": [ { "from": "bullet_tracer", "to": "astral_own_1a2b3c_bullet_tracer" } ] }
 */
export const WEAPONS_META_RENAMES_SCHEMA = 2;
export const WEAPONS_META_MAX_RENAMES = 8;
const RENAME_FROM = /^[A-Za-z0-9_]{1,96}$/;
const RENAME_TO = /^astral_[a-z0-9_]{1,89}$/;

function readJson(text) {
  try {
    return JSON.parse(String(text));
  } catch {
    throw new Error("Привязки трассеров: файл не JSON.");
  }
}

function readRenames(list) {
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.length > WEAPONS_META_MAX_RENAMES)
    throw new Error(`Привязки трассеров: переименований — список до ${WEAPONS_META_MAX_RENAMES}.`);
  const seen = new Set();
  return list.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item) || Object.keys(item).some((key) => key !== "from" && key !== "to"))
      throw new Error("Привязки трассеров: у переименования только поля from и to.");
    if (typeof item.from !== "string" || !RENAME_FROM.test(item.from))
      throw new Error("Привязки трассеров: from — имя правила следа, буквы, цифры и _, до 96 знаков.");
    if (typeof item.to !== "string" || !RENAME_TO.test(item.to))
      throw new Error("Привязки трассеров: to — правило Astral (astral_…, строчные буквы, цифры и _).");
    const key = item.from.toLowerCase();
    if (key === item.to || seen.has(key)) throw new Error(`Привязки трассеров: правило ${item.from} переименовано дважды или в себя.`);
    seen.add(key);
    return { from: item.from, to: item.to };
  });
}

/**
 * Слой привязок целиком: `{ bindings, renames }`. Схема 1 — только привязки (от одной), схема 2 — привязки и/или переименования
 * (хотя бы одно из двух). Любое отступление от формы — отказ с причиной.
 */
export function parseWeaponsMetaLayer(text) {
  const data = readJson(text);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Привязки трассеров: у файла должны быть только поля schema и bindings.");
  if (data.schema === WEAPONS_META_RENAMES_SCHEMA) {
    if (Object.keys(data).some((key) => !["schema", "bindings", "renames"].includes(key)))
      throw new Error("Привязки трассеров: у файла схемы 2 только поля schema, bindings и renames.");
    const renames = readRenames(data.renames);
    const bindings = data.bindings === undefined ? [] : readBindings(data.bindings);
    if (!bindings.length && !renames.length) throw new Error("Привязки трассеров: в файле нет ни привязок, ни переименований.");
    return { bindings, renames };
  }
  if (Object.keys(data).some((key) => key !== "schema" && key !== "bindings"))
    throw new Error("Привязки трассеров: у файла должны быть только поля schema и bindings.");
  if (data.schema !== WEAPONS_META_SCHEMA) throw new Error("Привязки трассеров: неизвестная схема файла.");
  return { bindings: readBindings(data.bindings), renames: [] };
}

/** Проверенные привязки из текста JSON; любое отступление от формы — отказ с причиной. У файла схемы 2 — его привязки (бывает пусто). */
export function parseWeaponsMetaBindings(text) {
  return parseWeaponsMetaLayer(text).bindings;
}

/** Текст слоя с переименованиями (схема 2): тот, что разбирает `parseWeaponsMetaLayer`. */
export function weaponsMetaRenamesPayload(renames) {
  const checked = parseWeaponsMetaLayer(JSON.stringify({ schema: WEAPONS_META_RENAMES_SCHEMA, renames })).renames;
  return `${JSON.stringify({ schema: WEAPONS_META_RENAMES_SCHEMA, renames: checked })}\n`;
}

function readBindings(list) {
  if (!Array.isArray(list) || list.length < 1 || list.length > WEAPONS_META_MAX_BINDINGS)
    throw new Error(`Привязки трассеров: нужно от 1 до ${WEAPONS_META_MAX_BINDINGS} привязок.`);
  const seen = new Set();
  return list.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item) || Object.keys(item).some((key) => !KEYS.includes(key)))
      throw new Error("Привязки трассеров: у привязки только поля weapon, tracerFx, chanceSP, chanceMP.");
    if (typeof item.weapon !== "string" || !WEAPON_NAME.test(item.weapon)) throw new Error("Привязки трассеров: имя ствола должно быть вида WEAPON_*.");
    if (typeof item.tracerFx !== "string" || !RULE_NAME.test(item.tracerFx))
      throw new Error("Привязки трассеров: правило следа — буквы, цифры и _, до 96 знаков (пусто — след убран).");
    if (seen.has(item.weapon)) throw new Error(`Привязки трассеров: ствол ${item.weapon} назван дважды.`);
    seen.add(item.weapon);
    return {
      weapon: item.weapon,
      tracerFx: item.tracerFx,
      chanceSP: readChance(item.chanceSP, `chanceSP у ${item.weapon}`),
      chanceMP: readChance(item.chanceMP, `chanceMP у ${item.weapon}`),
    };
  });
}

/** Текст файла привязок: тот, что разбирает `parseWeaponsMetaBindings` (порядок стволов как дан). */
export function weaponsMetaPayload(bindings) {
  const checked = parseWeaponsMetaBindings(JSON.stringify({ schema: WEAPONS_META_SCHEMA, bindings }));
  return `${JSON.stringify({ schema: WEAPONS_META_SCHEMA, bindings: checked })}\n`;
}
