import { hudChangesOf, hudFaceHasData, hudFaceModel } from "./hud-colour-model.js";

/*
 * Когда плитка рисует «цвета интерфейса» сама, а когда остаётся картинка каталога (12.12.2026).
 *
 * Часть редукса «Цвета интерфейса» (`catalogSlot: "hudcolor"`) показывает лицо по данным пака (`domain.hudcolor.changes`), если:
 *   • своей обложки у неё нет, или
 *   • обложка — прежняя плашка из квадратов «слева из игры, справа из файла автора» (её печь рисовала до 26.11.2026): такая плашка называет цвета
 *     внутренними именами игры, и лицо говорит о тех же цветах словами игрока.
 * Любая другая обложка (кадр мини-карты от печи, загруженная картинка) остаётся как есть: лицо её не вытесняет.
 */

const OLD_PLATE_CAPTION = "Цвета интерфейса: слева из игры, справа из файла автора";

const captionOf = (mod) => mod?.coverCaption || mod?.caption || mod?.media?.caption || "";
const hasCover = (mod) => Boolean(mod?.cover || mod?.image);
const isOldPlate = (mod) => captionOf(mod) === OLD_PLATE_CAPTION;

/** `{ changes }` — плитке рисовать лицо; `null` — картинка каталога, как была. */
export function hudFaceOf(mod) {
  if (mod?.catalogSlot !== "hudcolor") return null;
  if (hasCover(mod) && !isOldPlate(mod)) return null;
  const changes = hudChangesOf(mod);
  return changes.length && hudFaceHasData(hudFaceModel(changes)) ? { changes } : null;
}
