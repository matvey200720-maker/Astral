/*
 * Слова плитки «Цвета интерфейса» с числами (12.12.2026): «ещё 3 цвета», «цвета игроков: 5». Падеж зависит от числа, поэтому здесь функции по языку, а не строки словаря
 * (как `features/reshade/reshade-copy.js`). У французского `one` для 0 и 1, остальное `other`.
 */

const NBSP = " ";

const FORMS = {
  ru: { one: "ещё {n} цвет", few: "ещё {n} цвета", many: "ещё {n} цветов", other: "ещё {n} цвета" },
  uk: { one: "ще {n} колір", few: "ще {n} кольори", many: "ще {n} кольорів", other: "ще {n} кольору" },
  en: { one: "{n} more colour", other: "{n} more colours" },
  de: { one: "{n} weitere Farbe", other: "{n} weitere Farben" },
  pl: { one: "jeszcze {n} kolor", few: "jeszcze {n} kolory", many: "jeszcze {n} kolorów", other: "jeszcze {n} koloru" },
  fr: { one: "{n} autre couleur", other: "{n} autres couleurs" },
};

const PLAYERS = {
  ru: "Цвета игроков: {n}",
  uk: "Кольори гравців: {n}",
  en: "Player colours: {n}",
  de: "Spielerfarben: {n}",
  pl: "Kolory graczy: {n}",
  fr: `Couleurs des joueurs${NBSP}: {n}`,
};

const rules = new Map();
const categoryOf = (language, count) => {
  if (!rules.has(language)) rules.set(language, new Intl.PluralRules(language));
  return rules.get(language).select(count);
};

const fill = (text, count) => text.replace("{n}", String(count));

/** Слова плитки на языке окна; незнакомый язык — русский. */
export function hudCardCopy(language) {
  const code = Object.hasOwn(FORMS, language) ? language : "ru";
  return {
    more: (count) => (count > 0 ? fill(FORMS[code][categoryOf(code, count)] || FORMS[code].other, count) : ""),
    players: (count) => fill(PLAYERS[code], count),
  };
}
