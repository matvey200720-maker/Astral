// Слова «Витрины недели», которые зависят от числа, и короткие даты. Остальное — `tr()`, записи в `locales/ui-text/zone-weekly-0512.js`.

const LANGUAGES = ["ru", "uk", "en", "de", "pl", "fr"];
const pickLanguage = (language) =>
  LANGUAGES.includes(language) ? language : "en";

// Русский, украинский: 1 · 2–4 · 5+ (11–14 — «много»).
function eastSlavic(n, [one, few, many]) {
  const tens = n % 100;
  const ones = n % 10;
  if (ones === 1 && tens !== 11) return one;
  if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) return few;
  return many;
}

// Польский: 1 — только сама единица; 2–4 (кроме 12–14) · остальное.
function polish(n, [one, few, many]) {
  if (n === 1) return one;
  const tens = n % 100;
  const ones = n % 10;
  if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) return few;
  return many;
}

// Английский, немецкий — 1 и остальное; французский — 0 и 1 и остальное (`Intl.PluralRules("fr")`).
const twoForms = (n, [one, other]) => (n === 1 ? one : other);
const french = (n, [one, other]) => (n <= 1 ? one : other);

const CARDS = {
  ru: (n) => eastSlavic(n, ["карта", "карты", "карт"]),
  uk: (n) => eastSlavic(n, ["карта", "карти", "карт"]),
  en: (n) => twoForms(n, ["card", "cards"]),
  de: (n) => twoForms(n, ["Karte", "Karten"]),
  pl: (n) => polish(n, ["karta", "karty", "kart"]),
  fr: (n) => french(n, ["carte", "cartes"]),
};

const UNOPENED = {
  ru: () => "не открыто",
  uk: () => "не відкрито",
  en: () => "unopened",
  de: () => "ungeöffnet",
  pl: (n) => polish(n, ["nieotwarta", "nieotwarte", "nieotwartych"]),
  fr: (n) => french(n, ["non ouverte", "non ouvertes"]),
};

const LOCALES = {
  ru: "ru-RU",
  uk: "uk-UA",
  en: "en-GB",
  de: "de-DE",
  pl: "pl-PL",
  fr: "fr-FR",
};

/** «3 карты», «1 card». */
export function cardsWord(language, count) {
  const lang = pickLanguage(language);
  return `${count} ${CARDS[lang](count)}`;
}

/** «2 не открыто», «2 unopened». */
export function unopenedWord(language, count) {
  const lang = pickLanguage(language);
  return `${count} ${UNOPENED[lang](count)}`;
}

/** Дата `ГГГГ-ММ-ДД` коротко, день и месяц по-местному: «05.01», «05/01». */
export function shortDay(language, day) {
  if (!day) return "";
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(LOCALES[pickLanguage(language)], {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

/** Сколько осталось до смены недели: дни, часы, минуты (не меньше нуля). */
export function countdown(nextChangeAt, now = Date.now()) {
  const left = Math.max(0, Date.parse(nextChangeAt) - now);
  const minutes = Math.floor(left / 60_000);
  return {
    days: Math.floor(minutes / 1440),
    hours: Math.floor((minutes % 1440) / 60),
    minutes: minutes % 60,
  };
}
