/* locale-self-contained: все шесть языков (ru, uk, en, de, pl, fr) написаны в этом файле, словарь `ui-text` ему не нужен. */
/*
 * «Интерьеры серверов»: подпись у интерьера, показанного с дырами (решение ведущей 27.11.2026, ~15:10). Дыра — вещь (размещение в помещении), у которой нет
 * модели в наборе сервера: в кадре её нет, а в игре она остаётся как на сервере. Число — вещей, не моделей. Слова с числом — функцией по языку (склонение
 * ru, uk, pl; единственное и множественное en, de, fr), как `features/reshade/reshade-copy.js`.
 */

const NBSP = "\u00a0";

/** Форма слова для числа: ru и uk — one/few/many, pl — one/few/many, en и de — one/other, fr — one (0 и 1)/other. */
export function pluralForm(language, count) {
  const n = Math.abs(Math.trunc(Number(count) || 0));
  const last = n % 10;
  const lastTwo = n % 100;
  if (language === "ru" || language === "uk") {
    if (last === 1 && lastTwo !== 11) return "one";
    if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return "few";
    return "many";
  }
  if (language === "pl") {
    if (n === 1) return "one";
    if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return "few";
    return "many";
  }
  if (language === "fr") return n === 0 || n === 1 ? "one" : "other";
  return n === 1 ? "one" : "other";
}

/* «вещь» в форме для числа (после слов «не показано …» русский и украинский берут родительный). */
const THINGS = {
  ru: { one: "вещь", few: "вещи", many: "вещей" },
  uk: { one: "річ", few: "речі", many: "речей" },
  en: { one: "item", other: "items" },
  de: { one: "Objekt", other: "Objekte" },
  pl: { one: "przedmiotu", few: "przedmiotów", many: "przedmiotów" },
  fr: { one: "objet", other: "objets" },
};

const MODELS = {
  ru: { one: "модель", few: "модели", many: "моделей" },
  uk: { one: "модель", few: "моделі", many: "моделей" },
  en: { one: "model", other: "models" },
  de: { one: "Modell", other: "Modelle" },
  pl: { one: "modelu", few: "modeli", many: "modeli" },
  fr: { one: "modèle", other: "modèles" },
};

const wordFor = (table, language, count) => {
  const forms = table[language] || table.en;
  return forms[pluralForm(language, count)] || forms.other || forms.many;
};

/** «1 вещь», «2 вещи», «5 вещей»: число и слово в форме языка (для pl и fr — как после «не показано» / «affichés»). */
export const thingsCount = (language, count) =>
  `${count}${NBSP}${wordFor(THINGS, language, count)}`;

/** Что осталось как на сервере, и почему. */
const SENTENCE = {
  ru: (what) => `Не показано ${what}: в игре они останутся как на сервере`,
  uk: (what) => `Не показано ${what}: у грі вони залишаться, як на сервері`,
  en: (what) => `Not shown: ${what} — in the game they stay as on the server`,
  de: (what) =>
    `Nicht angezeigt: ${what} — im Spiel bleiben sie wie auf dem Server`,
  pl: (what) => `Nie pokazano ${what}: w grze zostaną takie jak na serwerze`,
  fr: (what) =>
    `Non affiché${NBSP}: ${what} — dans le jeu, ils restent comme sur le serveur`,
};

/**
 * Подпись у интерьера с дырами. `items` — число вещей без модели (реестр `missing.items`); нет его — по `models` (число моделей). Дыр нет — пустая строка.
 */
export function gapsCaption(language, { items = 0, models = 0 } = {}) {
  const say = SENTENCE[language] || SENTENCE.en;
  if (items > 0) return say(thingsCount(language, items));
  if (models > 0)
    return say(`${models}${NBSP}${wordFor(MODELS, language, models)}`);
  return "";
}

const NOT_FOUND = {
  ru: (hash, what) => `Модель не найдена: ${hash} (${what})`,
  uk: (hash, what) => `Модель не знайдено: ${hash} (${what})`,
  en: (hash, what) => `Model not found: ${hash} (${what})`,
  de: (hash, what) => `Modell nicht gefunden: ${hash} (${what})`,
  pl: (hash, what) => `Nie znaleziono modelu: ${hash} (${what})`,
  fr: (hash, what) => `Modèle introuvable${NBSP}: ${hash} (${what})`,
};

/* Число вещей в скобках у строки списка: сама форма слова, без родительного. */
const THINGS_PLAIN = {
  ru: { one: "вещь", few: "вещи", many: "вещей" },
  uk: { one: "річ", few: "речі", many: "речей" },
  en: { one: "item", other: "items" },
  de: { one: "Objekt", other: "Objekte" },
  pl: { one: "przedmiot", few: "przedmioty", many: "przedmiotów" },
  fr: { one: "objet", other: "objets" },
};

/* Модели открытого помещения нет — она в других помещениях интерьера. */
const ELSEWHERE = {
  ru: "в других помещениях",
  uk: "в інших приміщеннях",
  en: "in other rooms",
  de: "in anderen Räumen",
  pl: "w innych pomieszczeniach",
  fr: "dans d’autres pièces",
};

/**
 * Строка списка ненайденных моделей: «Модель не найдена: a0319480 (3 вещи)». Хеш как есть (без 0x), имён у них нет. Число — по сцене открытой комнаты;
 * `elsewhere` — сцена комнаты уже собрана, а этой модели в ней нет: «(в других помещениях)». Сцены ещё нет — строка без скобки, а не с прочерком.
 */
export function notFoundLine(language, hash, count, elsewhere = false) {
  const line = NOT_FOUND[language] || NOT_FOUND.en;
  const clean = String(hash || "").replace(/^0x/i, "");
  if (!(count > 0))
    return elsewhere
      ? line(clean, ELSEWHERE[language] || ELSEWHERE.en)
      : line(clean, "").replace(/\s*\(\)$/, "");
  const forms = THINGS_PLAIN[language] || THINGS_PLAIN.en;
  return line(
    clean,
    `${count}${NBSP}${forms[pluralForm(language, count)] || forms.other || forms.many}`,
  );
}
