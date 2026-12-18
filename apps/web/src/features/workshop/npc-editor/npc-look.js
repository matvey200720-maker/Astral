/*
 * Правки редактора «NPC» (13.12.2026): границы ползунков, нормальная форма облика и работа человека.
 *
 * Править можно любого человека-NPC игры (17.12.2026, решение владельца): список педов приходит из файлов игры
 * (`npc-data.js: useNpcList`), а здесь — только правки по id.
 *
 * Правка лежит в `astral.npc.project.v1`. Хранится не только включённое: выключенная перекраска помнит цвет, а выключенная
 * модель — донора, чтобы переключатель не стирал настройки. В игру уезжает только включённое (`installProject`): договор с
 * главным процессом — `apps/desktop/src/npc/npc-project.js`
 * (`{ models: { <id>: { colour?, opacity?, donor?, own?, pin?, animation? } } }`).
 *
 * «Своя модель» (`own`) в работе не хранится между запусками: файл и готовая модель живут только в памяти главного процесса,
 * поэтому после перезапуска окна человек выбирает файл заново (`restoreNpcDraft` сбрасывает её).
 */

/** Пед, с которого открывается редактор, пока человек не выбрал другого: парковщик (у него проверена и анимация). */
export const NPC_DEFAULT_ID = "s_m_y_valet_01";

/** Вид id педа игры (как в главном процессе: `npc-project.js`). */
export const NPC_ID = /^[a-z0-9_]{3,48}$/;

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
  const own = raw?.own || {};
  /* Модель игры и своя модель — одно место: вместо NPC встаёт либо одна, либо другая. */
  const donorOn = model.on === true && NPC_ID.test(model.donor || "");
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
      on: donorOn && own.on !== true,
      donor: NPC_ID.test(model.donor || "") ? model.donor : "",
      pin: model.pin !== false,
    },
    own: { on: own.on === true },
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

/**
 * Новая работа с правкой одной части облика (`colour`, `opacity`, `model`, `own`, `animation`) или переключателем модели
 * (`mode`: `game`, `donor`, `own`). Включить модель игры — значит выключить свою и наоборот.
 */
export function withLookChange(draft, id, section, values) {
  const look = lookInDraft(draft, id);
  /* «mode» — переключатель «Как в игре / Из игры / Своя модель» одним действием: одна запись в истории, а не две. */
  const next =
    section === "mode"
      ? {
          ...look,
          model: { ...look.model, on: values.mode === "donor" },
          own: { on: values.mode === "own" },
        }
      : { ...look, [section]: { ...look[section], ...values } };
  if (section === "model" && values.on === true) next.own = { on: false };
  if (section === "own" && values.on === true)
    next.model = { ...next.model, on: false };
  return {
    npcs: {
      ...(draft?.npcs || {}),
      [id]: normalizeNpcLook(next),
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
  look.colour.on ||
  look.opacity.on ||
  look.model.on ||
  look.own.on ||
  look.animation.on;

/** Что включено на самом деле: договор установки (только включённое, у каждого педа из работы). */
export function installProject(draft) {
  const models = {};
  for (const id of Object.keys(draft?.npcs || {}).sort()) {
    if (!NPC_ID.test(id)) continue;
    const look = lookInDraft(draft, id);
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
    if (look.own.on) {
      entry.own = true;
      entry.pin = true;
    }
    if (look.animation.on) entry.animation = look.animation.source;
    if (Object.keys(entry).length) models[id] = entry;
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
      for (const [id, raw] of Object.entries(stored.npcs))
        if (NPC_ID.test(id) && raw && typeof raw === "object")
          npcs[id] = normalizeNpcLook({ ...raw, own: { on: false } });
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
