/*
 * Слова строки «Фонари вдоль трасс», что зависят от числа и языка (12.12.2026): «≈ N столбов и N источников света
 * на всём острове». Склонение по числу — у русского, украинского и польского три формы, у остальных две, поэтому это
 * функция словаря по языку, а не строка в `ui-text/` (так же устроены слова ReShade, `features/reshade/reshade-copy.js`).
 * Числа пишет `Intl.NumberFormat` на языке окна. Остальные подписи строки — обычные `tr("…")`.
 */

const LANGUAGES = ["ru", "uk", "en", "de", "pl", "fr"];

/* Формы слова по категории `Intl.PluralRules`; нет нужной категории — берётся `other`. */
const POLE_WORDS = {
  ru: { one: "столб", few: "столба", many: "столбов", other: "столба" },
  uk: { one: "стовп", few: "стовпи", many: "стовпів", other: "стовпа" },
  en: { one: "pole", other: "poles" },
  de: { one: "Mast", other: "Masten" },
  pl: { one: "słup", few: "słupy", many: "słupów", other: "słupa" },
  fr: { one: "poteau", other: "poteaux" },
};

const LIGHT_WORDS = {
  ru: {
    one: "источник света",
    few: "источника света",
    many: "источников света",
    other: "источника света",
  },
  uk: {
    one: "джерело світла",
    few: "джерела світла",
    many: "джерел світла",
    other: "джерела світла",
  },
  en: { one: "light source", other: "light sources" },
  de: { one: "Lichtquelle", other: "Lichtquellen" },
  pl: {
    one: "źródło światła",
    few: "źródła światła",
    many: "źródeł światła",
    other: "źródła światła",
  },
  fr: { one: "source de lumière", other: "sources de lumière" },
};

/* Предложение целиком: числа и слова подставляются на места `{0}`…`{3}`. */
const COUNT_LINES = {
  ru: "≈ {0} {1} и {2} {3} на всём острове",
  uk: "≈ {0} {1} і {2} {3} на всьому острові",
  en: "≈ {0} {1} and {2} {3} across the whole island",
  de: "≈ {0} {1} und {2} {3} auf der ganzen Insel",
  pl: "≈ {0} {1} i {2} {3} na całej wyspie",
  fr: "≈ {0} {1} et {2} {3} sur toute l’île",
};

const known = (language) => (LANGUAGES.includes(language) ? language : "en");

const wordFor = (words, language, count) => {
  const forms = words[language];
  const category = new Intl.PluralRules(language).select(count);
  return forms[category] ?? forms.other;
};

/** Число на языке окна: «12 345» у русского, «12,345» у английского. */
export function highwayNumber(language, value) {
  return new Intl.NumberFormat(known(language)).format(
    Math.round(Number(value) || 0),
  );
}

/** «≈ 12 345 столбов и 12 345 источников света на всём острове» на языке окна. */
export function highwayCountLine(language, poles, lights) {
  const code = known(language);
  const nPoles = Math.round(Number(poles) || 0);
  const nLights = Math.round(Number(lights) || 0);
  return COUNT_LINES[code]
    .replace("{0}", highwayNumber(code, nPoles))
    .replace("{1}", wordFor(POLE_WORDS, code, nPoles))
    .replace("{2}", highwayNumber(code, nLights))
    .replace("{3}", wordFor(LIGHT_WORDS, code, nLights));
}
