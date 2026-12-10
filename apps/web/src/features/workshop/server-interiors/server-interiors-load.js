/*
 * «Интерьеры серверов»: сцена помещения читается минуту и больше (файлы сервера и игры), поэтому кадр грузится строго — холст
 * не открывается раньше листов (`strictFirstLoad`, `readMaxMs` у `ModelStage`), а свой источник листов считается читателем
 * (`{ owes: true }`). Опыт `strict-load-off` (`stage-exp.js`) — прежний путь, для замера «до» из той же сборки.
 */

import { stageExperiments } from "../model-stage/stage-exp.js";
import { LIMIT_MS } from "../stage-loader/use-sheets-progress.js";

const STRICT = Object.freeze({
  strictFirstLoad: true,
  readMaxMs: LIMIT_MS,
  sheetsOwe: true,
});
/* «До» — как прежде: источник без долга, заставка ждёт молчание 15 с. */
const AS_BEFORE = Object.freeze({ sheetsOwe: false });

export const serverStageLoad = () =>
  stageExperiments().has("strict-load-off") ? AS_BEFORE : STRICT;
