/*
 * «Блеск ляжет на K из N листов» — слово после числа склоняется по языку окна (`Intl.PluralRules`, у французского `one` — 0 и 1), поэтому строка —
 * функцией, а не ключом словаря. K и N — числа, N ≥ 2: у части листов блеск лёг, у части нет.
 */

const FORMS = {
  ru: { one: "листа", few: "листов", many: "листов", other: "листа" },
  uk: { one: "аркуша", few: "аркушів", many: "аркушів", other: "аркуша" },
  en: { one: "sheet", other: "sheets" },
  de: { one: "Textur", other: "Texturen" },
  pl: { one: "arkusza", few: "arkuszy", many: "arkuszy", other: "arkusza" },
  fr: { one: "feuille", other: "feuilles" },
};

const LINES = {
  ru: (k, n, word) => `Блеск ляжет на ${k} из ${n} ${word}.`,
  uk: (k, n, word) => `Блиск ляже на ${k} з ${n} ${word}.`,
  en: (k, n, word) => `Gloss will reach ${k} of ${n} ${word}.`,
  de: (k, n, word) => `Der Glanz greift auf ${k} von ${n} ${word}.`,
  pl: (k, n, word) => `Połysk obejmie ${k} z ${n} ${word}.`,
  fr: (k, n, word) => `La brillance s’appliquera à ${k} des ${n} ${word}.`,
};

const rules = new Map();

/** Строка о части листов на языке `language`; неизвестный язык — английский. */
export function glossReachLine(language, reached, total) {
  const code = LINES[language] ? language : "en";
  if (!rules.has(code)) rules.set(code, new Intl.PluralRules(code));
  const word = FORMS[code][rules.get(code).select(total)] ?? FORMS[code].other;
  return LINES[code](reached, total, word);
}
