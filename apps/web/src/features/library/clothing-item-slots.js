import { tr } from "../../locales/ui.js";
import { paintPairOf } from "./clothing-placements.js";

/*
 * Своя покраска одежды — строка библиотеки на каждую вещь (ТЗ 06.10.2026, вечер, задача 3).
 *
 * Прежде одна карточка на категорию, и «Удалить» снимало все её моды (14.10); теперь каждая вещь и каждая
 * работа тату — своя строка. Вынесено из `CatalogPages.jsx` (потолок размера файла).
 */

/**
 * @param {{
 *   items: object[],
 *   categories: object[],
 *   localized: (value: object) => string,
 *   mods: object[],
 * }} input `items` — установленные вещи (`installedClothingItems`), `categories` — плитки одежды каталога
 * @returns {object[]} плитки строк
 */
export function clothingItemSlots({ items, categories, localized, mods }) {
  const byId = new Map(categories.map((slot) => [slot.id, slot]));
  return items.map((item) => {
    const category = byId.get(item.slot) || null;
    const kind = localized(category?.labels || category?.title) || "";
    const title = item.name || kind || tr("Вещь");
    const pair = paintPairOf(item, mods);
    const placedOn = pair?.item
      ? [
          `${tr("вместо «{item}»").replace("{item}", pair.item)}${pair.more ? ` +${pair.more}` : ""}`,
          tr("в игре"),
        ].join(" | ")
      : "";
    return {
      id: item.id,
      category: item.slot,
      title: { ru: title, en: title },
      description: placedOn
        ? {
            ru: placedOn,
            uk: placedOn,
            en: placedOn,
            de: placedOn,
            pl: placedOn,
            fr: placedOn,
          }
        : {
            ru: [kind, tr("своя покраска в игре")].filter(Boolean).join(" · "),
            en: [kind, "own paint in game"].filter(Boolean).join(" · "),
            fr: [kind, "peinture personnalisée en jeu"]
              .filter(Boolean)
              .join(" · "),
          },
      image: category?.image || "",
      fallbackImage: category?.fallbackImage,
      ...(pair
        ? {
            pair: {
              ...pair,
              kindImage: category?.fallbackImage || category?.image || "",
            },
          }
        : {}),
    };
  });
}
