/*
 * Строки арены в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа): чистые функции без
 * DOM — какая строка открывается щелчком по кадру, где на кадре нужна тонкая обводка и какие вещи зала стоят строками по категориям.
 * Их берут вход (`ArenaStudio`), панель слоёв (`ArenaLayersV1.jsx`) и тест.
 */

import {
  arenaObjectModel,
  arenaObjects,
} from "@modovik/climb-contract/recolor/arena-objects";
import { arenaRemovableKeys } from "@modovik/climb-contract/recolor/arenas";
import {
  ARENA_ITEM_CATEGORIES,
  arenaItemCategory,
} from "./arena-item-categories.js";

/* Строка вещей зала — `items:<категория>`; остальные строки называются, как разделы редактора. */
export const ARENA_V1_ITEMS = "items:";

export const arenaV1ItemsRow = (category) => `${ARENA_V1_ITEMS}${category}`;
export const arenaV1CategoryOf = (row) =>
  typeof row === "string" && row.startsWith(ARENA_V1_ITEMS)
    ? row.slice(ARENA_V1_ITEMS.length)
    : "";

/*
 * Правка 2 владельца к V1: тонкая обводка — только у вещей, которых в зале много (кресла, полотна, экраны, таблички, вещи
 * зала). Весь пол, стены, потолок, фасад, подсветка, одна звезда, «Всё сразу» — без подсветки: и так ясно, что правишь.
 */
const OUTLINE_ROWS = new Set([
  "seats",
  "objects",
  "exits",
  "screens",
  "signs",
  "logos",
  "posters",
  "outLogos",
  "outBanners",
  "replace",
]);

/** Правило выделения на кадре для открытой строки: `"outline"` или `"none"`. */
export function arenaV1Selection(row) {
  if (!row) return "none";
  return OUTLINE_ROWS.has(row) || arenaV1CategoryOf(row) ? "outline" : "none";
}

/**
 * Какую строку раскрыть по щелчку в кадре: решение кадра `arenaPickRoute` (`arena-pick.js`). Вещь зала — строка её категории
 * (оболочка со стеной под курсором — «Покраска стен», категория `shell`); вещь со своим разделом — его строка; надпись над входом —
 * «Название арены».
 */
export function arenaV1RowOfRoute(server, route) {
  if (!route) return null;
  if (route.kind === "item") {
    const model = arenaObjectModel(server, route.entity);
    return model ? arenaV1ItemsRow(arenaItemCategory(model)) : null;
  }
  return route.target?.tool || route.tool || null;
}

/*
 * Вещи зала по категориям (бывшие «Слои» и «Предметы зала»): `[{ id, label, models, keys, removable, count }]` в порядке
 * категорий, как в прежнем списке «Предметов зала», с оболочкой (`shell`: её стены красятся по комнатам, но не убираются).
 * `removable` — номера, что можно убрать из игры (у сервера без описи убираемых — пусто). Опись сервера постоянна — раскладка
 * считается один раз на сервер.
 */
const categoryCache = new Map();

export function arenaV1Categories(server) {
  if (categoryCache.has(server)) return categoryCache.get(server);
  const objects = arenaObjects(server);
  const allowed = arenaRemovableKeys(server);
  const byId = new Map();
  for (const model of objects?.models || []) {
    if (!model.keys?.length) continue;
    const id = arenaItemCategory(model);
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(model);
  }
  const out = Object.freeze(
    ARENA_ITEM_CATEGORIES.filter((category) => byId.has(category.id)).map(
      (category) => {
        const models = byId.get(category.id);
        const keys = models.flatMap((model) => model.keys);
        const removable = allowed ? keys.filter((key) => allowed.has(key)) : [];
        return Object.freeze({
          id: category.id,
          label: category.label,
          models,
          keys,
          removable,
          count: keys.length,
        });
      },
    ),
  );
  categoryCache.set(server, out);
  return out;
}

/** Категория вещи по номеру сущности (`""` — не вещь зала). */
export function arenaV1CategoryOfKey(server, key) {
  if (!Number.isInteger(key)) return "";
  const model = arenaObjectModel(server, key);
  return model ? arenaItemCategory(model) : "";
}
