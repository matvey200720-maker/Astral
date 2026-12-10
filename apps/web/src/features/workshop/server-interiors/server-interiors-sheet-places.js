/*
 * «Интерьеры серверов»: своя картинка по местам листа в кадре — тем же `placeImageInIslands`, с теми же местами и подгонкой, что у установки
 * (`sheetOpOf`): без `fit` — растянуто с прозрачным фоном, «вписать» и «заполнить» оставляют под полями лист игры. Равенство байт держит тест.
 */

import { placeImageInIslands } from "@modovik/climb-contract/recolor/arena-slots";

const WHOLE_SHEET = Object.freeze({ rect: Object.freeze([0, 0, 1, 1]) });
const TRANSFORMS = Object.freeze({
  contain: Object.freeze({ fit: "contain", background: "keep" }),
  cover: Object.freeze({ fit: "cover", background: "keep" }),
});
const STRETCH = Object.freeze({ fit: "stretch", background: "clear" });

/** Новые пиксели листа с картинкой `picture` (`{ rgba, width, height }`) в местах `islands`; нет мест — на весь лист. Исходные не меняются. */
export function placeSheetPicture(rgba, width, height, picture, fit, islands) {
  return placeImageInIslands(
    new Uint8ClampedArray(rgba),
    width,
    height,
    islands?.length ? islands : [WHOLE_SHEET],
    picture,
    TRANSFORMS[fit] || STRETCH,
  );
}
