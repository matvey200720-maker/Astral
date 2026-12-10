/*
 * Аксессуар на «нижнем слое» (владелец, 09.12.2026: «кобуры и прочие аксессуары лежат во вкладке «Верх», а должны в «Аксессуары»»).
 *
 * Компонент `accs` — «нижний слой» игры (рубашка под курткой), и таксономия кладёт его в категорию «Верх» (`taxonomy.js`). Но серверы
 * пользуются им и как запасным местом для навесного: у Majestic в `accs` лежат кобуры, повязки, крылья, кулоны, шарфы — вики зовёт всё это
 * «undershirt». Компонент у них общий, и узнать аксессуар можно только по названию, тегам и подвиду карточки, тем же способом, что крой верха
 * (`garment-kinds.js`: `garmentKindOf`). Правило чистое и одно: мастерская (полка слота), каталог (подкатегория) и Главная берут его отсюда.
 *
 * Решает первое слово названия: «Рубашка с галстуком» — рубашка (нижний слой), «Подтяжки с рубашкой» — аксессуар. Названия без слов
 * (`Нижний слой №0.179`) ничего не говорят — такая вещь остаётся нижним слоем: догадка вместо данных ломала бы настоящие рубашки.
 * Явный `domain.clothing.subkind` сильнее названия: `"accessory"` — аксессуар, `"underlayer"` — нижний слой.
 *
 * Вкладка — только полка. Компонент педа вещи не меняется: она надевается и ставится в игру в свой настоящий `accs`
 * (`catalogItemWear` берёт компонент из самой вещи, а не из вкладки).
 */
import { GARMENT_WORDS } from "./garment-kinds.js";

/** Подвиды карточки (`domain.clothing.subkind`), которые решают без названия. */
export const ACCESSORY_SUBKIND = "accessory";
export const UNDERLAYER_SUBKIND = "underlayer";

/*
 * Слова аксессуаров по порядку, как у `GARMENT_WORDS`: id вида и признак. Основы слов (не слова целиком): у кириллицы в JS нет границ слова
 * (`\b` не работает), а склонения («цепь», «цепочка», «цепи») этим и покрываются; латинские слова — с границами.
 */
export const ACCESSORY_WORDS = Object.freeze([
  ["holster", /кобур|портупе|holster|harness/],
  [
    "chain",
    /цеп(?:ь|ей|ью|и(?![а-я])|очк|очек)|ожерел|колье|кулон|подвеск|чокер|ошейник|медальон|(?<![а-я])крест(?:ик|а|у|ом|е|ы|ов)?(?![а-я])|\bchains?\b|necklace|pendant|choker|locket|medallion/,
  ],
  [
    "scarf",
    /галстук|бабочк|шарф|платок|платк|бандан|косынк|\bties?\b|bow ?tie|scarf|bandana|neckerchief|cravat/,
  ],
  ["strap", /подтяжк|ремен|ремн|ремешк|suspender|\bbelts?\b|\bstraps?\b/],
  [
    "badge",
    /бейдж|значок|жетон|удостоверен|нашивк|шеврон|погон|рация|рации|рацию|\bbadges?\b|\bradio\b/,
  ],
  [
    "band",
    /повязк|нарукавн|наруч|браслет|кольц|перстн|печатк|серьг|пирсинг|armband|wristband|bracer|\brings?\b|earrings?|piercing/,
  ],
  ["rig", /разгрузк|подсумк|chest ?rig|tactical ?rig|\brig\b|pouch/],
  [
    "extra",
    /аксессуар|крыл(?:ья|ьев|ьям|ьями)|гитар|надувн|хвост|пип-?бой|\bwings?\b|guitar|\btail\b|pip-?boy|accessor/,
  ],
]);

const textOf = (names) =>
  (Array.isArray(names) ? names : [])
    .filter(Boolean)
    .map((name) => String(name).toLowerCase().replace(/ё/g, "е"))
    .join(" | ");

/* Место первого слова верха (рубашка, футболка, майка, свитер, жилет…) в тексте или -1: то же слово, что у `garmentKindOf`. */
function garmentAt(text) {
  let first = -1;
  for (const [, pattern] of GARMENT_WORDS.jbib) {
    const at = text.search(pattern);
    if (at >= 0 && (first < 0 || at < first)) first = at;
  }
  return first;
}

/** Первый вид аксессуара в тексте: `{ kind, at }` или `null`. */
function accessoryAt(text) {
  let found = null;
  for (const [kind, pattern] of ACCESSORY_WORDS) {
    const at = text.search(pattern);
    if (at >= 0 && (!found || at < found.at)) found = { kind, at };
  }
  return found;
}

/**
 * Вид аксессуара вещи на нижнем слое или `null`, если вещь — настоящий нижний слой (или верх).
 * `component` — компонент педа карточки; `names` — всё, что называет вещь (название, теги, названия вещей из «Заменяет»);
 * `subkind` — `domain.clothing.subkind` карточки.
 * Названия решают только у `accs`: у `jbib` слово «галстук» — рубашка с галстуком, верх остаётся верхом; `jbib` уходит только по явному подвиду.
 */
export function accessoryKindOf({ component, names = [], subkind = "" } = {}) {
  const own = String(subkind || "")
    .trim()
    .toLowerCase();
  if (own === UNDERLAYER_SUBKIND) return null;
  if (own === ACCESSORY_SUBKIND)
    return component === "accs" || component === "jbib" ? "accessory" : null;
  if (component !== "accs") return null;
  const text = textOf(names);
  if (!text.trim()) return null;
  const hit = accessoryAt(text);
  if (!hit) return null;
  const garment = garmentAt(text);
  return garment >= 0 && garment < hit.at ? null : hit.kind;
}

/**
 * Подвид, который конвейер пишет карточке вещи с настоящим названием (`domain.clothing.subkind`): `"accessory"` — аксессуар, `"underlayer"` — настоящая рубашка
 * (слово верха стоит раньше слова аксессуара или аксессуара нет, а слово верха есть), `""` — название ничего не решает (пустое или безымянное «Нижний слой №…»):
 * подвид не ставится, догадки нет. Только `accs`.
 */
export function accessorySubkindOf({ component, names = [] } = {}) {
  if (component !== "accs") return "";
  const text = textOf(names);
  if (!text.trim()) return "";
  if (accessoryKindOf({ component, names })) return ACCESSORY_SUBKIND;
  return garmentAt(text) >= 0 ? UNDERLAYER_SUBKIND : "";
}
