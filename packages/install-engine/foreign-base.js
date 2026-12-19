/*
 * «Игра изменена другой сборкой» — признак, который окно показывает одной строкой (разбор 14.12.2026, игрок GTA 5 RP).
 *
 * У игрока в `update.rpf` стояла чужая сборка: 677 МБ данных вне оглавления, ~400 МБ штатных данных выброшено, 19 штатных файлов
 * изменены. Astral молча взял её основой, пересобрал архив и ставил моды поверх — а сбой игры (`Game Init`, ошибка загрузки) человек
 * получал, не понимая, что дело в самой игре, а не в моде. Теперь подготовка при первом снятии основы и при подмене архива снаружи
 * сверяет живой архив и пишет признак в состояние слоя (`astralLayer.foreignBase`); окно говорит: «Игра изменена другой сборкой —
 * сначала Настройки → Игра → Сбросить GTA до стандартной». Тихой пересборки нет, но и отказа нет: многие играют на своих сборках
 * сознательно, поэтому признак — совет, а не замок.
 *
 * Два признака, оба считаются без чтения архива (числа уже есть):
 *   `dead-space` — данные вне оглавления: штатный `update.rpf` их почти не несёт, чужая сборка (OpenIV, «lite») оставляет сотни
 *                  мегабайт (счёт сборки `compose.deadBytesBefore`, он же пишет строку журнала `prepare-log.js`);
 *   `size`       — размер живого архива не равен размеру штатного `update/update.rpf` из описи игры (`stockBytes`, опись —
 *                  `apps/desktop/src/stock-reset/stock-manifest.js`). Только там, где живой архив чужой по определению: первая
 *                  подготовка без следов самого Astral и подмена снаружи (после наших же правок размер штатному не равен).
 *
 * Ставит признак только такое событие (первая основа, подмена снаружи); прежний держится, пока основа по числам такая же
 * чужая (`carriedForeignBase`): проверка файлов магазином или сброс возвращают штатный архив — признак уходит сам.
 */

/** Разница в размере и мёртвое место, с которых архив считается чужим: те же 16 МБ, что у строки журнала. */
export const FOREIGN_BASE_BYTES = 16 * 1024 * 1024;

const finite = (value) => Number.isFinite(value) && value >= 0;

/**
 * Признак чужой сборки по числам события или `null`, если архив не вызывает сомнений.
 *
 * @param {object} input
 * @param {{deadBytesBefore?: number} | null} [input.compose] счёт сборки (`composeCountOf`)
 * @param {number | null} [input.liveBytes] размер живого `update.rpf` в момент события
 * @param {number | null} [input.stockBytes] размер штатного `update.rpf` из описи игры, если опись известна
 * @param {boolean} [input.measureSize] сверять размер: живой архив чужой по определению (нет следов самого Astral)
 * @param {string} [input.at] время события
 */
export function foreignBaseVerdict({
  compose = null,
  liveBytes = null,
  stockBytes = null,
  measureSize = false,
  at = new Date().toISOString(),
} = {}) {
  const reasons = [];
  const dead = compose?.deadBytesBefore;
  if (finite(dead) && dead > FOREIGN_BASE_BYTES) reasons.push("dead-space");
  const sizeKnown = finite(liveBytes) && finite(stockBytes) && stockBytes > 0;
  if (
    measureSize &&
    sizeKnown &&
    Math.abs(liveBytes - stockBytes) > FOREIGN_BASE_BYTES
  )
    reasons.push("size");
  if (!reasons.length) return null;
  return {
    reasons,
    ...(finite(dead) ? { deadBytes: Math.round(dead) } : {}),
    ...(finite(liveBytes) ? { liveBytes: Math.round(liveBytes) } : {}),
    ...(sizeKnown ? { stockBytes: Math.round(stockBytes) } : {}),
    at,
  };
}

/**
 * Прежний признак на подготовке, которая новую основу не снимала. Основу между подготовками могла снять установка
 * (`rebaseDirectUpdateIfNeeded`), подготовка этого не видит и переносила признак прежней: после «Сбросить GTA до стандартной»
 * человеку снова советовали сброс (журнал игрока 1.0.41). Признак уходит, когда нынешняя основа по числам штатная: мёртвого
 * места за порогом нет, а размер равен размеру штатного `update.rpf`; размер штатного неизвестен — когда основа сменилась.
 *
 * @param {object} input
 * @param {object | null} input.previous прежний признак
 * @param {{deadBytesBefore?: number} | null} [input.compose] счёт сборки над нынешней основой
 * @param {number | null} [input.baseBytes] размер нынешней основы
 * @param {number | null} [input.stockBytes] размер штатного `update.rpf`
 * @param {boolean} [input.baseChanged] основа не та, что в прошлую подготовку
 */
export function carriedForeignBase({
  previous,
  compose = null,
  baseBytes = null,
  stockBytes = null,
  baseChanged = false,
}) {
  if (!previous) return null;
  const dead = compose?.deadBytesBefore;
  if (finite(dead) && dead > FOREIGN_BASE_BYTES) return previous;
  if (finite(baseBytes) && finite(stockBytes) && stockBytes > 0)
    return Math.abs(baseBytes - stockBytes) > FOREIGN_BASE_BYTES
      ? previous
      : null;
  return baseChanged ? null : previous;
}

/** Признак для ответа подготовки: сохранённый в состоянии слоя или `null`. */
export const foreignBaseOf = (target) =>
  target?.astralLayer?.foreignBase || null;
