/*
 * Настоящее имя и подвид вещи «нижнего слоя» (`accs`) проекта (09.12.2026, владелец: «кобуры и прочие аксессуары лежат во вкладке «Верх»»).
 *
 * У Majestic в `accs` лежит не только нижняя одежда, но и кобуры, кулоны, крылья, шарфы (`accessory-kinds.js`). Вещь паков, которых нет в базе серверов
 * (`server-base`, сверка с вики), получала безымянное «Нижний слой №0.185», и по такому названию аксессуар не узнать. Имя берётся так:
 *   1. из базы серверов, если там настоящее имя (`projectItemName`);
 *   2. иначе с вики Majestic по сквозному номеру: в `accs` он на 2000 больше номера файла в коллекции `mp_[mf]_clothes_pack0` (на 63 вещах базы номер вики
 *      и номер файла сходятся именно так; у вещей новее базы это то же правило, а не измеренное — поэтому в таблице отчёта у каждой строки стоит источник);
 *      Имя берётся без цвета в начале (`withoutColour`): вики называет вещь по первой расцветке, а карточка держит все.
 *   3. иначе имени нет — вещь называется «Нижний слой №…» и подвид ей не ставится.
 * Подвид (`domain.clothing.subkind`) выводит `accessorySubkindOf` из настоящего имени: `accessory` или `underlayer`; без имени — пусто.
 *
 * Таблица вики — `majestic-undershirt-data.js`, её обновляет `scripts/build-majestic-undershirt-names.mjs`.
 */
import { accessorySubkindOf } from "./accessory-kinds.js";
import { MAJESTIC_UNDERSHIRT_ROWS } from "./majestic-undershirt-data.js";

/** Сквозной номер вики в `accs` = номер файла в коллекции + это число. */
export const MAJESTIC_UNDERSHIRT_BASE = 2000;
/** Коллекция серверных паков Majestic, чьи номера вики считает правило выше. */
const COLLECTION = /^mp_[mf]_clothes_pack0$/;

const tables = new Map();
const tableOf = (gender) => {
  if (!tables.has(gender)) {
    tables.set(
      gender,
      new Map(
        (MAJESTIC_UNDERSHIRT_ROWS[gender] ?? []).map(
          ([global, textures, name]) => [global, { global, textures, name }],
        ),
      ),
    );
  }
  return tables.get(gender);
};

/*
 * Вики называет вещь по первой расцветке («Черное колье-цепочка…»), а карточка держит все расцветки файла, и обложка у неё может быть любой из них:
 * «Черное колье» с красной обложкой читается ошибкой (ведущая, 09.12.2026). Поэтому имя с вики берётся без цвета в начале — у карточки с цветом в
 * названии его не стало. Цвета — слова-прилагательные целиком («чёрное», «бежево-чёрное», «светло-серое»): материал («деревянный», «золотая»)
 * остаётся, и слово не одно — единственное слово названия не режется.
 */
const COLOUR_WORD =
  /^(?:черн|бел|красн|син|голуб|зелен|желт|жёлт|оранжев|фиолетов|розов|сер|коричнев|бежев|бордов|малинов|салатов|лилов|сиренев|бирюзов|кремов|молочн|оливков|песочн|мятн|персиков|светл|темн|тёмн)(?:ый|ий|ая|яя|ое|ее|ые|ие|ой|о)$/iu;

/** Имя без цвета в начале («Бежево-черное колье с лентой» → «Колье с лентой»); нечего резать — как есть. */
export function withoutColour(name) {
  const text = String(name ?? "").trim();
  const [first, ...rest] = text.split(/\s+/u);
  if (!rest.length || !first.split("-").every((part) => COLOUR_WORD.test(part)))
    return text;
  const cut = rest.join(" ");
  return cut.charAt(0).toLocaleUpperCase("ru") + cut.slice(1);
}

/** Безымянное имя вещи `accs` («Нижний слой №0.185», «Нижний слой №5.3»): ничего не говорит о вещи. */
export const isGenericUndershirtName = (name) =>
  /^Нижний слой №/u.test(String(name ?? "").trim());

/** Строка вики для вещи или `null`: `{ global, textures, name }`; `drawable` — номер файла в коллекции. */
export function majesticUndershirtRow({ gender, collection, drawable }) {
  if (!COLLECTION.test(String(collection ?? "").toLowerCase())) return null;
  const number = Number(drawable);
  if (!Number.isInteger(number) || number < 0) return null;
  return tableOf(gender).get(number + MAJESTIC_UNDERSHIRT_BASE) ?? null;
}

/**
 * Имя и подвид вещи проекта. `baseName` — имя из базы серверов (может быть безымянным или пустым). Не `accs` или вещь не проекта — имя как есть, подвида нет.
 * Возвращает `{ name, subkind, wiki }`: `wiki` — строка вики, если имя взято с неё.
 */
export function undershirtOf({
  project,
  component,
  gender,
  collection,
  drawable,
  baseName = "",
}) {
  if (component !== "accs" || !project)
    return { name: baseName, subkind: "", wiki: null };
  const wiki =
    !baseName || isGenericUndershirtName(baseName)
      ? project.server === "majestic"
        ? majesticUndershirtRow({ gender, collection, drawable })
        : null
      : null;
  const name = wiki ? withoutColour(wiki.name) : baseName;
  const real = isGenericUndershirtName(name) ? "" : name;
  return {
    name,
    subkind: accessorySubkindOf({ component, names: [real] }),
    wiki,
  };
}
