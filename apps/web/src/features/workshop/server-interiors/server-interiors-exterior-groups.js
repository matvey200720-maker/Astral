/*
 * «Снаружи» интерьеров серверов: группы деталей здания в панели «Предметы» — по-человечески, а не по именам моделей игры (слово ведущей 27.11.2026:
 * «Башня отеля», «Фасад казино», «Крыша», «Вывески», «Земля и парковка», «Ограждения и столбики»).
 * Модели — штатные из игры (`hei_ch3_12_*`, `vw_*`) и пропсы сервера (`serverProps` реестра); группа определяется правилом по имени модели, порядок правил — от
 * частного к общему. Чего правило не назвало, идёт в «Прочее здание». Подписи — русские данные: перевод словарём окна в месте отрисовки.
 */

export const EXTERIOR_CATEGORIES = Object.freeze([
  Object.freeze({ id: "tower", label: "Башня отеля" }),
  Object.freeze({ id: "podium", label: "Подиум и основание" }),
  Object.freeze({ id: "facade", label: "Фасад казино" }),
  Object.freeze({ id: "roof", label: "Крыша" }),
  Object.freeze({ id: "signs", label: "Вывески" }),
  Object.freeze({ id: "doors", label: "Двери и входы" }),
  Object.freeze({ id: "ground", label: "Земля и парковка" }),
  Object.freeze({ id: "fences", label: "Ограждения и столбики" }),
  Object.freeze({
    id: "serverprops",
    label: "Ограждения, банкоматы, столбики сервера",
  }),
  Object.freeze({ id: "other", label: "Прочее здание" }),
]);

/* Те же группы у любого другого здания (автомастерская, магазин): про отель и казино там ни слова. */
const GENERIC_LABELS = Object.freeze({
  tower: "Верх здания",
  facade: "Фасад",
});
const GENERIC_CATEGORIES = Object.freeze(
  EXTERIOR_CATEGORIES.map((item) =>
    GENERIC_LABELS[item.id]
      ? Object.freeze({ ...item, label: GENERIC_LABELS[item.id] })
      : item,
  ),
);

/** Группы панели «Предметы» снаружи: у Diamond Casino — его слова, у остальных зданий — общие. */
export const exteriorCategoriesFor = (diamond) =>
  diamond ? EXTERIOR_CATEGORIES : GENERIC_CATEGORIES;

/* Правила по имени модели (без регистра); первое сработавшее решает. */
const RULES = Object.freeze([
  ["signs", /sign|logo|neon|billboard|letter/],
  ["doors", /door|gate_?entr|entrance/],
  /* Забор у дороги (`cs3_07_roadfence01`) — ограждение, а не земля: правило земли ловило «road» (06.12.2026). */
  ["fences", /fence|barrier|bollard/],
  [
    "ground",
    /ground|overlay|park(ing)?|road|asphalt|terrain|pavement|sidewalk|lawn|grass/,
  ],
  [
    "fences",
    /fence|barrier|bollard|post|pole|rope|rail|stanchion|column_?small/,
  ],
  ["serverprops", /atm|bench|bin|trash|lamp_?post|streetlight|kiosk|cashpoint/],
  ["roof", /roof|top|skylight|helipad/],
  ["tower", /tower|hotel|sky|upper|high/],
  ["podium", /bottom|podium|base|plinth|foundation|fake_int_shell|shell/],
  ["facade", /facade|front|glass|wall|casino|cassino|win/],
]);

/** Группа детали по имени её модели — по правилам имени (запас, если реестр групп не назвал). */
export function exteriorCategoryOf(modelName) {
  const name = String(modelName || "").toLowerCase();
  for (const [id, pattern] of RULES) if (pattern.test(name)) return id;
  return "other";
}

/**
 * Определитель групп записи реестра: модель, названная в `exterior.parts` (группа → имена моделей штатного здания), идёт в свою группу; пропсы сервера
 * (`exterior.serverProps`) — в «Ограждения, банкоматы, столбики сервера»; всё остальное — по правилам имени.
 */
export function exteriorCategoryResolver(exterior) {
  const named = new Map();
  for (const [id, names] of Object.entries(exterior?.parts || {}))
    for (const name of names || []) named.set(String(name).toLowerCase(), id);
  const props = new Set(
    (exterior?.serverProps || []).map((item) =>
      String(item?.name || "").toLowerCase(),
    ),
  );
  return (modelName) => {
    const name = String(modelName || "").toLowerCase();
    return (
      named.get(name) ||
      (props.has(name) ? "serverprops" : exteriorCategoryOf(name))
    );
  };
}

/** Подпись группы (русский ключ словаря окна). */
export const exteriorCategoryLabel = (id) =>
  EXTERIOR_CATEGORIES.find((item) => item.id === id)?.label || "Прочее здание";
