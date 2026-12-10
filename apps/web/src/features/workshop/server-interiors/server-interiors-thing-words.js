/*
 * «Интерьеры серверов»: человеческое имя вещи вместо внутреннего имени модели — в заголовке панели, строках списка и первом слове имени взятой части
 * («Стойка · Дерево»). Есть человеческое имя вещи из панели — оно; нет — вид по имени модели, а затем по листам (светильники) и разделу списка.
 * Слова по наклону («Стена», «Пол») — отдельно (`server-interiors-surface-role.js`). Ответы — русские ключи словаря; перевод в месте отрисовки.
 */

/* Вид по имени модели: правила от частного к общему, первое сработавшее решает. */
const KINDS = Object.freeze([
  [/(?:^|_)stool|barstool/, "Стул"],
  [/counter|reception|(?:^|_)bar(?:_|\d|$)/, "Стойка"],
  [/armchair|sofa|couch|seat|chair|kreslo/, "Кресло"],
  [/table|desk/, "Стол"],
  [/(?:^|_)pics?(?:_|\d|$)|painting|poster|picture/, "Картина"],
  [/lamp|light|chandel|chan_/, "Светильник"],
  [/plant|flower|palm|tree/, "Растение"],
  [/door/, "Дверь"],
  /* «…_det3» у паков серверов — детали помещения: кирпич стен, балки. */
  [/(?:^|_)det\d*(?:_|$)/, "Деталь"],
]);

/* Раздел списка вещей (`INTERIORS_ITEM_CATEGORIES`) → слово, когда имя модели ни о чём не говорит. */
const BY_GROUP = Object.freeze({
  chairs: "Стул",
  seats: "Кресло",
  tables: "Стол",
  posters: "Картина",
  light: "Лампы",
  plants: "Растение",
  doors: "Дверь",
  detail: "Деталь",
  shell: "Стены, пол и потолок",
});

const LAMPS = "Лампы";
/* Слово листа-светильника у слов элементов вещи (`itemElementWord`). */
const LIGHT_SHEET = "Свет";
/* Слова, которые ничего не говорят о том, что это за вещь: тогда имя части берётся по наклону поверхности. */
const VAGUE = Object.freeze(["Вещь", "Деталь"]);

export const THING_WORDS = Object.freeze([...new Set([...KINDS.map(([, word]) => word), ...Object.values(BY_GROUP), "Вещь"])]);

export const isVagueWord = (word) => VAGUE.includes(word);

/* Имя из панели — это имя модели (как есть или с пробелами вместо подчёркиваний), а не слово для человека. */
function isModelName(title, name) {
  const shown = String(title || "").toLowerCase();
  return !shown || shown === name || shown === name.replace(/_/g, " ") || shown.includes("_");
}

/**
 * Слово вместо имени модели; `""` — имя `title` уже человеческое. `group` — раздел вещи (id), `groupLabel` — его подпись (снаружи разделы свои),
 * `sheets` — слова листов вещи (`itemElementWord`).
 */
export function namelessWord(title, model, { group = "", groupLabel = "", sheets = [] } = {}) {
  const name = String(model || "").toLowerCase();
  if (!isModelName(title, name)) return "";
  const kind = KINDS.find(([pattern]) => pattern.test(name))?.[1];
  if (kind && !isVagueWord(kind)) return kind;
  /* Модель из склеенных светильников: имя ни о чём, а листы — свет. */
  if (sheets.length && sheets.filter((word) => word === LIGHT_SHEET).length * 2 >= sheets.length) return LAMPS;
  return kind || BY_GROUP[group] || groupLabel || "Вещь";
}
