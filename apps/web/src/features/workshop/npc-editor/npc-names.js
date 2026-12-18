/*
 * Имена педов для списка «Какой NPC» и «Модели игры» (17.12.2026): слева человеческое имя на языке окна, справа игровой id
 * (`s_m_y_cop_01`). Имена не из словаря интерфейса целиком, а собираются из «роли» педа (`cop`, `bevhills`, `ashley`):
 * таблица ролей — `npc-names-data.js` (шесть языков, мужская и женская формы), здесь — разбор id, выбор формы по полу и
 * различение двойников («Пляжник» молодой, «Пляжник» пожилой).
 */

import { currentUiLanguage } from "../../../locales/ui.js";
import { PED_ROLE_NAMES } from "./npc-names-data.js";

const LANGUAGES = Object.freeze(["ru", "uk", "en", "de", "pl", "fr"]);
const FIRST = Object.freeze({ ru: 0, uk: 1, en: 2, de: 3, pl: 4, fr: 5 });

/* Приставки категорий: `a_m_y_` (прохожий), `s_f_m_` (служащий), `g_m_y_` (бандит), `u_` (особый), сюжетные и онлайн. */
const PREFIX = /^(?:[a-z]_[mf]_[myo]_|ig_|csb_|mp_g_m_|mp_[mf]_|g_[mf]_)/;
const AGE = /^[a-z]_[mf]_([myo])_/;

/* Возраст из id (`_y` — молодой, `_o` — пожилой, `_m` без слова): добавляется только двойнику, чтобы различить. */
const AGE_WORDS = Object.freeze({
  y: {
    ru: "молодой|молодая",
    uk: "молодий|молода",
    en: "young",
    de: "jung",
    pl: "młody|młoda",
    fr: "jeune",
  },
  o: {
    ru: "пожилой|пожилая",
    uk: "літній|літня",
    en: "elderly",
    de: "älter",
    pl: "starszy|starsza",
    fr: "âgé|âgée",
  },
});

const languageOf = (language) =>
  LANGUAGES.includes(language) ? language : currentUiLanguage();

/** Роль педа: id без приставки категории и без номера (`a_f_y_bevhills_02` → `bevhills`). */
export const roleOf = (id) =>
  String(id || "")
    .replace(PREFIX, "")
    .replace(/_\d+$/, "");

/* «м|ж» → нужная форма; одна форма — она. */
function formOf(text, gender) {
  const parts = String(text).split("|");
  return parts.length > 1 && gender === "female" ? parts[1] : parts[0];
}

/** «bevhills» без таблицы — читаемо, а не пусто: слова из id с большой буквы. */
function humanized(token) {
  const words = String(token).replace(/_/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "";
}

/** Имя роли на языке окна (форма — по полу). */
export function roleName(role, gender, language) {
  const code = languageOf(language);
  const row = PED_ROLE_NAMES[role];
  return row ? formOf(row[FIRST[code]], gender) : humanized(role);
}

/**
 * Имена списка: `Map<id, имя>` для массива `{ id, gender }`. Одинаковые имена различаются возрастом (`a_m_y_` и `a_m_o_`),
 * потом номером из id (`_02` → «2»); то, что осталось, остаётся как есть — справа всё равно виден id.
 */
export function pedLabels(models, language) {
  const code = languageOf(language);
  const base = new Map();
  for (const model of models)
    base.set(model.id, roleName(roleOf(model.id), model.gender, code));
  const count = new Map();
  for (const name of base.values()) count.set(name, (count.get(name) || 0) + 1);
  const result = new Map();
  for (const model of models) {
    let name = base.get(model.id);
    if (count.get(name) > 1) {
      const age = AGE.exec(model.id)?.[1];
      const word = AGE_WORDS[age]?.[code];
      if (word) name = `${name}, ${formOf(word, model.gender)}`;
    }
    result.set(model.id, name);
  }
  const again = new Map();
  for (const name of result.values())
    again.set(name, (again.get(name) || 0) + 1);
  for (const model of models) {
    const name = result.get(model.id);
    const number = /_(\d+)$/.exec(model.id)?.[1];
    if (again.get(name) > 1 && number)
      result.set(model.id, `${name} ${Number(number)}`);
  }
  return result;
}

/** Имя одного педа (без различения двойников): там, где списка под рукой нет. */
export const pedLabel = (id, gender, language) =>
  roleName(roleOf(id), gender, language);
