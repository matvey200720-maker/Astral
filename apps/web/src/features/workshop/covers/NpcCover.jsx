import { stockCover } from "./stock-covers.js";

/*
 * Обложка «NPC» — штатная картинка вида (13.12.2026): парковщик из файлов игры, стоит на сетке на чёрном, как у «Прострелов» и
 * зданий. Её снимает съёмщик обложек (`scripts/stock-covers-live`, рецепт `npc`) с самого кадра редактора в полной загрузке:
 * ничего не нарисовано. Плитка — готовая картинка, живой сцены на полке нет; пока картинки нет, плитка — тёмная плашка.
 */
export default function NpcCover() {
  const stock = stockCover("npc");
  if (!stock) return null;
  return (
    <img
      className="workshop-cover-image workshop-cover-stock"
      data-photo=""
      src={stock.url}
      alt=""
      draggable="false"
      decoding="async"
    />
  );
}
