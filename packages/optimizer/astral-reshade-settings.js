/*
 * Общий файл настроек Astral ReShade, схема 1 (15.12.2026): один файл на все
 * игры и серверы, без профилей. Его пишут двое — Astral (`by: "app"`) и панель
 * в игре (`by: "panel"`), поэтому здесь только чистые функции: прочитать то,
 * что известно приложению, и собрать новый документ из старого и правки. Сам
 * файл читает и пишет главный процесс (`apps/desktop/src/astral-reshade-settings.js`).
 *
 * Правила схемы, которые держит этот файл:
 *   - писатель меняет только свои поля, `rev` растёт на единицу, незнакомые
 *     поля (чужие разделы, поля будущих версий) остаются как были;
 *   - приложение не трогает `hud`, `minimap`, `bigmap`, `sky`, `effects`,
 *     `world`, а у прицела — только `enabled`;
 *   - клавиша: `{ vk, ctrl, shift, alt }` или `null` (не назначена); нельзя
 *     Esc, Enter, кнопки мыши, W A S D и пробел, а F12, F10, PrintScreen и
 *     уже занятая нами клавиша — предупреждение, не запрет.
 */

import { RESHADE_DLSS_FIELDS, RESHADE_PRESET_IDS } from "./reshade.js";

export const ASTRAL_SETTINGS_SCHEMA = 1;

export const ASTRAL_LANGUAGES = Object.freeze([
  "ru",
  "uk",
  "en",
  "de",
  "pl",
  "fr",
]);

/** Клавиши схемы в порядке показа; у `panel` есть умолчание. */
export const ASTRAL_KEY_SLOTS = Object.freeze([
  "panel",
  "hideAll",
  "crosshair",
  "hudEdit",
  "picture",
  "compare",
  "sky",
  "dlss",
]);

/** Insert, как у прежней вкладки ReShade. */
export const ASTRAL_PANEL_KEY = Object.freeze({
  vk: 45,
  ctrl: false,
  shift: false,
  alt: false,
});

/* Левая и правая кнопки мыши, Enter, Esc, пробел, A, D, S, W. */
export const ASTRAL_KEY_FORBIDDEN_VK = Object.freeze([
  1, 2, 13, 27, 32, 65, 68, 83, 87,
]);

/* PrintScreen и F10 занимает ReShade, F12 — снимок экрана Steam. */
const WARNED_VK = Object.freeze({
  44: "reshade",
  121: "reshade",
  123: "steam",
});

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
/* Число — только число: `null`, `""` и `true` у `Number()` дают 0 и 1, а в настройках это не значения. */
const isNumber = (value) => typeof value === "number" && Number.isFinite(value);
const count = (value, fallback = 0) =>
  Number.isInteger(value) && value >= 0 ? value : fallback;

/** Клавиша из файла или окна: `{ vk, ctrl, shift, alt }` либо `null`. */
export function astralKey(value) {
  if (!isObject(value)) return null;
  const vk = value.vk;
  if (!Number.isInteger(vk) || vk < 1 || vk > 254) return null;
  return {
    vk,
    ctrl: value.ctrl === true,
    shift: value.shift === true,
    alt: value.alt === true,
  };
}

export const sameAstralKey = (first, second) =>
  Boolean(first) &&
  Boolean(second) &&
  first.vk === second.vk &&
  first.ctrl === second.ctrl &&
  first.shift === second.shift &&
  first.alt === second.alt;

/** Запрещённая клавиша: с любыми Ctrl, Shift, Alt. */
export const astralKeyForbidden = (key) =>
  ASTRAL_KEY_FORBIDDEN_VK.includes(astralKey(key)?.vk);

/**
 * Предупреждения о клавише: `[{ why: "steam" | "reshade" }]` и
 * `[{ why: "used", slot }]` — клавишу уже держит другая строка `keys`.
 */
export function astralKeyWarnings(key, slot, keys = {}) {
  const value = astralKey(key);
  if (!value) return [];
  const found = [];
  const reason = WARNED_VK[value.vk];
  if (reason && !value.ctrl && !value.shift && !value.alt)
    found.push({ why: reason });
  for (const other of ASTRAL_KEY_SLOTS)
    if (other !== slot && sameAstralKey(value, astralKey(keys[other])))
      found.push({ why: "used", slot: other });
  return found;
}

const defaultKeys = () => ({
  panel: { ...ASTRAL_PANEL_KEY },
  ...Object.fromEntries(
    ASTRAL_KEY_SLOTS.filter((slot) => slot !== "panel").map((slot) => [
      slot,
      null,
    ]),
  ),
});

/** Документ целиком — для файла, которого ещё нет. */
export const defaultAstralSettings = () => ({
  schema: ASTRAL_SETTINGS_SCHEMA,
  rev: 0,
  by: "app",
  appLanguage: "ru",
  enabled: true,
  panel: { language: "auto", scale: 100 },
  keys: defaultKeys(),
  crosshair: {
    enabled: false,
    hideGame: true,
    ordinary: {},
    sniper: { enabled: false },
    classes: {
      WEAPON_PISTOL: null,
      WEAPONTYPE_SMG: null,
      WEAPONTYPE_RIFLE: null,
      WEAPONTYPE_SHOTGUN: null,
      WEAPON_THROWN: null,
    },
  },
  picture: { enabled: false, preset: null, strength: 100 },
  dlss: { enabled: false },
  hud: {},
  minimap: {},
  bigmap: {},
  sky: {},
  effects: {},
  world: {},
});

/** Файл написан версией новее известной: его читают на умолчаниях и не трогают. */
export const astralSettingsTooNew = (raw) =>
  isObject(raw) && Number(raw.schema) > ASTRAL_SETTINGS_SCHEMA;

/** То, что приложение знает о файле; чего нет — умолчания схемы. */
export function readAstralSettings(raw) {
  const source = isObject(raw) && !astralSettingsTooNew(raw) ? raw : {};
  const keys = isObject(source.keys) ? source.keys : {};
  const crosshair = isObject(source.crosshair) ? source.crosshair : {};
  const picture = isObject(source.picture) ? source.picture : {};
  const dlss = isObject(source.dlss) ? source.dlss : {};
  return {
    schema: ASTRAL_SETTINGS_SCHEMA,
    rev: count(source.rev),
    by: source.by === "panel" ? "panel" : "app",
    appLanguage: ASTRAL_LANGUAGES.includes(source.appLanguage)
      ? source.appLanguage
      : "ru",
    enabled: source.enabled !== false,
    keys: Object.fromEntries(
      ASTRAL_KEY_SLOTS.map((slot) => [
        slot,
        slot === "panel"
          ? (astralKey(keys.panel) ?? { ...ASTRAL_PANEL_KEY })
          : astralKey(keys[slot]),
      ]),
    ),
    crosshair: { enabled: crosshair.enabled === true },
    picture: {
      enabled: picture.enabled === true,
      preset: RESHADE_PRESET_IDS.includes(picture.preset)
        ? picture.preset
        : null,
      strength: isNumber(picture.strength)
        ? Math.round(clamp(picture.strength, 0, 100))
        : 100,
    },
    dlss: {
      enabled: dlss.enabled === true,
      ...Object.fromEntries(
        RESHADE_DLSS_FIELDS.map((field) => [
          field.id,
          isNumber(dlss[field.id]) ? clamp(dlss[field.id], 0, 1) : 1,
        ]),
      ),
    },
  };
}

const level = (value) => Math.round(clamp(Number(value), 0, 1) * 1000) / 1000;

/*
 * Новый документ: прежний (или умолчания) плюс правка приложения. Правка — в
 * форме `readAstralSettings`: `{ enabled, keys: { <клавиша>: {…} | null },
 * crosshair: { enabled }, picture: { enabled, preset, strength }, dlss:
 * { enabled, intensity, … } }`. Всё, чего нет в правке, остаётся в документе
 * как было, включая незнакомые поля. Не принятое — в `skipped` по пути поля.
 */
export function patchAstralSettings(
  raw,
  patch = {},
  { by = "app", language = null } = {},
) {
  const base = isObject(raw)
    ? JSON.parse(JSON.stringify(raw))
    : defaultAstralSettings();
  const skipped = [];
  const section = (name) => {
    if (!isObject(base[name])) base[name] = {};
    return base[name];
  };
  const change = isObject(patch) ? patch : {};

  if (typeof change.enabled === "boolean") base.enabled = change.enabled;
  if (ASTRAL_LANGUAGES.includes(language)) base.appLanguage = language;

  if (isObject(change.keys)) {
    for (const [slot, value] of Object.entries(change.keys)) {
      const key = value === null ? null : astralKey(value);
      if (
        !ASTRAL_KEY_SLOTS.includes(slot) ||
        (value !== null && !key) ||
        (slot === "panel" && !key) ||
        astralKeyForbidden(key)
      )
        skipped.push(`keys.${slot}`);
      else section("keys")[slot] = key;
    }
  }

  if (isObject(change.crosshair) && "enabled" in change.crosshair) {
    if (typeof change.crosshair.enabled === "boolean")
      section("crosshair").enabled = change.crosshair.enabled;
    else skipped.push("crosshair.enabled");
  }

  if (isObject(change.picture)) {
    const picture = change.picture;
    if ("enabled" in picture) {
      if (typeof picture.enabled === "boolean")
        section("picture").enabled = picture.enabled;
      else skipped.push("picture.enabled");
    }
    if ("preset" in picture) {
      if (
        picture.preset === null ||
        RESHADE_PRESET_IDS.includes(picture.preset)
      )
        section("picture").preset = picture.preset;
      else skipped.push("picture.preset");
    }
    if ("strength" in picture) {
      if (isNumber(picture.strength))
        section("picture").strength = Math.round(
          clamp(picture.strength, 0, 100),
        );
      else skipped.push("picture.strength");
    }
  }

  if (isObject(change.dlss)) {
    const dlss = change.dlss;
    if ("enabled" in dlss) {
      if (typeof dlss.enabled === "boolean")
        section("dlss").enabled = dlss.enabled;
      else skipped.push("dlss.enabled");
    }
    for (const field of RESHADE_DLSS_FIELDS) {
      if (!(field.id in dlss)) continue;
      if (isNumber(dlss[field.id]))
        section("dlss")[field.id] = level(dlss[field.id]);
      else skipped.push(`dlss.${field.id}`);
    }
  }

  base.schema = ASTRAL_SETTINGS_SCHEMA;
  base.rev = count(base.rev) + 1;
  base.by = by === "panel" ? "panel" : "app";
  return { settings: base, skipped };
}
