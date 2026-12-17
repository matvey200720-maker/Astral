/*
 * Обложка «Облаков» редукса (13.11.2026, приёмка 16.12.2026).
 *
 * Часть — набор облачных шапок: архив `v_clouds.rpf` целиком либо россыпь моделей `cloudhat_*.ydr` и словарей `cloudhat_*.ytd`. Облака в игре — не картинка неба, а модели-«шапки» с
 * шейдерами `clouds_*`, которые красит свет суток и погоды. Обложка — кадр неба с этими шапками: файлы автора читает `author-clouds.js`, снимает окно (`shooter-service.js: cloudSkyShot`).
 * Здесь — какие файлы части относятся к шапкам, подписи обложки и слова отказа для журнала печи.
 */

/** Где в игре лежит архив облачных шапок. */
export const STOCK_CLOUD_PLACE = "x64b.rpf:levels/gta5/cloudhats/v_clouds.rpf";

/** Файлы облачных шапок части — архив шапок, модели и словари; прочее в части (реквизит) шапок не касается. */
export const HAT_FILE = /^(?:v_clouds\.rpf|(?:cloudhat_[a-z0-9_]+|alt_vlight)\.(?:ytd|ydr))$/i;

/** Подписи обложки (ключи словаря окна, `ui-text/zone-own-covers-1311.js`). */
export const CLOUD_CAPTIONS = Object.freeze({
  sky: "Небо под таймциклом автора, облака игры: в его файле облака те же, что в игре",
  same: "Облака в файле автора те же, что в игре",
  author: "Облака из файла автора под его таймциклом",
  gameSky: "Облака из файла автора под небом игры",
});

/** Подпись кадра: `changed` — у автора есть свои модели или листы, `ownSky` — небо кадра из его таймцикла. */
export function cloudCaption({ changed, ownSky }) {
  if (changed) return ownSky ? CLOUD_CAPTIONS.author : CLOUD_CAPTIONS.gameSky;
  return ownSky ? CLOUD_CAPTIONS.sky : CLOUD_CAPTIONS.same;
}

/** Почему обложки нет — в журнал печи. */
export const CLOUD_SAY = Object.freeze({
  noGame: "облака: игры нет (--game и --keys), небо с облаками автора не снять",
  noWindow: "облака: окна-съёмщика нет, небо с облаками автора не снять",
  noFrame: "облака: кадр неба с облаками автора не снят",
});
