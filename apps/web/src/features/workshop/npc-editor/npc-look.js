/*
 * Правки редактора «NPC» (13.12.2026): каталог педов проверки, границы ползунков, нормальная форма облика и работа в хранилище окна.
 *
 * Правка лежит в `astral.npc.project.v1`. Хранится не только включённое: выключенная перекраска помнит цвет, а выключенная подмена
 * модели — донора, чтобы переключатель не стирал настройки. В игру уезжает только включённое (`installProject`): договор с главным
 * процессом — `apps/desktop/src/npc/npc-project.js` (`{ models: { <id>: { colour?, opacity?, donor?, pin?, animation? } } }`).
 */

/** Педы проверки: те, у кого заплатка проверена в игре (12.12.2026). Подпись — русская строка, переводится при показе. */
export const NPC_MODELS = Object.freeze([
  Object.freeze({ id: "s_m_y_valet_01", name: "Парковщик", gender: "male" }),
  Object.freeze({ id: "s_f_y_cop_01", name: "Полицейская", gender: "female" }),
]);

export const NPC_DEFAULT_ID = NPC_MODELS[0].id;

export const npcModelOf = (id) =>
  NPC_MODELS.find((model) => model.id === id) || null;

/* Известные модели-доноры: остальные показываются своим игровым именем. Русские подписи — ключи словаря окна. */
const DONOR_NAMES = Object.freeze({
  s_m_y_clown_01: "Клоун",
  s_m_y_mime: "Мим",
  s_m_y_fireman_01: "Пожарный",
  s_m_m_doctor_01: "Врач",
  s_m_m_scientist_01: "Учёный",
  s_m_m_bouncer_01: "Охранник клуба",
  s_m_y_prismuscl_01: "Заключённый",
  s_m_m_snowcop_01: "Полицейский в зимней форме",
  s_m_y_hwaycop_01: "Дорожный полицейский",
  s_m_m_lifeinvad_01: "Сотрудник Life Invader",
});

/** Русская подпись донора или `""` (тогда показывается игровое имя). */
export const donorName = (id) => DONOR_NAMES[id] || "";

/** Границы настроек в процентах (как у ползунков). */
export const NPC_LIMITS = Object.freeze({
  strength: Object.freeze({ min: 5, max: 100, standard: 100 }),
  brightness: Object.freeze({ min: 20, max: 200, standard: 100 }),
  opacity: Object.freeze({ min: 5, max: 99, standard: 85 }),
});

const HEX = /^#[0-9a-f]{6}$/i;
/* Словарь анимации игры: `amb@world_human_…@base.ycd` (то же правило, что у главного процесса). */
const ANIMATION_NAME =
  /^amb@world_human_[a-z0-9_]+(?:@[a-z0-9_]+)*@base\.ycd$/i;
const DEFAULT_COLOUR = "#2a70e8";
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const numberOr = (value, fallback) =>
  Number.isFinite(Number(value)) ? Number(value) : fallback;

/** Нормальная форма облика одного педа: все части на месте, числа в границах. */
export function normalizeNpcLook(raw) {
  const colour = raw?.colour || {};
  const opacity = raw?.opacity || {};
  const model = raw?.model || {};
  const animation = raw?.animation || {};
  return {
    colour: {
      on: colour.on === true,
      hex: HEX.test(String(colour.hex || ""))
        ? String(colour.hex).toLowerCase()
        : DEFAULT_COLOUR,
      strength: clamp(
        numberOr(colour.strength, 1),
        NPC_LIMITS.strength.min / 100,
        NPC_LIMITS.strength.max / 100,
      ),
      brightness: clamp(
        numberOr(colour.brightness, 1),
        NPC_LIMITS.brightness.min / 100,
        NPC_LIMITS.brightness.max / 100,
      ),
    },
    opacity: {
      on: opacity.on === true,
      value: clamp(
        numberOr(opacity.value, NPC_LIMITS.opacity.standard / 100),
        NPC_LIMITS.opacity.min / 100,
        NPC_LIMITS.opacity.max / 100,
      ),
    },
    model: {
      on: model.on === true && /^[a-z0-9_]{3,48}$/.test(model.donor || ""),
      donor: /^[a-z0-9_]{3,48}$/.test(model.donor || "") ? model.donor : "",
      pin: model.pin !== false,
    },
    animation: {
      on: animation.on === true && ANIMATION_NAME.test(animation.source || ""),
      source: ANIMATION_NAME.test(animation.source || "")
        ? String(animation.source).toLowerCase()
        : "",
    },
  };
}

/** Облик педа в работе. */
export const lookInDraft = (draft, id) => normalizeNpcLook(draft?.npcs?.[id]);

/** Пустая работа: ничего не настроено. */
export const createNpcDraft = () => ({ npcs: {} });

/** Новая работа с правкой одной части облика (`colour`, `opacity`, `model`, `animation`). */
export function withLookChange(draft, id, section, values) {
  const look = lookInDraft(draft, id);
  return {
    npcs: {
      ...(draft?.npcs || {}),
      [id]: normalizeNpcLook({
        ...look,
        [section]: { ...look[section], ...values },
      }),
    },
  };
}

/** Облик педа стёрт: «как в игре». */
export function withoutLook(draft, id) {
  const npcs = { ...(draft?.npcs || {}) };
  delete npcs[id];
  return { npcs };
}

/** Есть ли у педа хоть одна включённая часть. */
export const lookIsActive = (look) =>
  look.colour.on || look.opacity.on || look.model.on || look.animation.on;

/** Что включено на самом деле: договор установки (только известные педы и только включённое). */
export function installProject(draft) {
  const models = {};
  for (const model of NPC_MODELS) {
    const look = lookInDraft(draft, model.id);
    const entry = {};
    if (look.colour.on)
      entry.colour = {
        hex: look.colour.hex,
        strength: look.colour.strength,
        brightness: look.colour.brightness,
      };
    if (look.opacity.on) entry.opacity = look.opacity.value;
    if (look.model.on) {
      entry.donor = look.model.donor;
      if (look.model.pin) entry.pin = true;
    }
    if (look.animation.on) entry.animation = look.animation.source;
    if (Object.keys(entry).length) models[model.id] = entry;
  }
  return { models };
}

export const draftIsEmpty = (draft) =>
  Object.keys(installProject(draft).models).length === 0;

/** Подпись работы для очереди: одинаковая работа — одинаковая подпись. */
export const draftSignature = (draft) => JSON.stringify(installProject(draft));

export const NPC_STORAGE_KEY = "astral.npc.project.v1";

export function restoreNpcDraft(storage = globalThis.localStorage) {
  try {
    const stored = JSON.parse(storage?.getItem(NPC_STORAGE_KEY) || "null");
    if (
      stored &&
      typeof stored === "object" &&
      stored.npcs &&
      typeof stored.npcs === "object" &&
      !Array.isArray(stored.npcs)
    ) {
      const npcs = {};
      for (const model of NPC_MODELS)
        if (stored.npcs[model.id])
          npcs[model.id] = normalizeNpcLook(stored.npcs[model.id]);
      return { npcs };
    }
  } catch {
    /* хранилище закрыто или записано чужим — работа с начала */
  }
  return createNpcDraft();
}

export function saveNpcDraft(draft, storage = globalThis.localStorage) {
  try {
    storage?.setItem(NPC_STORAGE_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}
