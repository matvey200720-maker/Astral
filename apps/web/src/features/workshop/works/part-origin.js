/*
 * Ссылка работы на часть каталога, из которой её открыли кнопкой «Редактировать».
 *
 * Живёт в самой работе (запись «Моих работ») или проекте студии, а не в памяти окна: копия работы и перезапуск её не теряют,
 * а установка по ней знает, чьи нетронутые файлы класть вместе с проектом («большой режим»: мини-карта, таймцикл).
 * Как `packOrigin` у большой карты, только на уровне работы. Старые работы ссылки не имеют и ставятся, как раньше — одним проектом.
 *
 * `version` — версия пакета части в момент открытия: установка кладёт файлы автора только той же версии.
 * `local` — часть открыта из локального пакета: его файлы окно читает без проверки подписи, в большой режим они не идут.
 */

export const PART_ORIGIN_FIELD = "partOrigin";

const MAX_ID = 160;
const MAX_VERSION = 64;

const clean = (value, limit) => String(value ?? "").trim().slice(0, limit);

/** Ссылка в каноничном виде или `null`, если это не ссылка (нет части или версии). */
export function normalizePartOrigin(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const partId = clean(value.partId, MAX_ID);
  const version = clean(value.version, MAX_VERSION);
  if (!partId || !version) return null;
  return {
    modId: clean(value.modId, MAX_ID) || partId,
    partId,
    version,
    ...(value.local === true ? { local: true } : {}),
  };
}

/** Ссылка работы, проекта или записи списка работ. */
export const partOriginOf = (holder) => normalizePartOrigin(holder?.[PART_ORIGIN_FIELD]);

/** Поле для вставки в запись: пусто, если ссылки нет (так записи без ссылки не меняются ни на байт). */
export function partOriginField(value) {
  const link = normalizePartOrigin(value);
  return link ? { [PART_ORIGIN_FIELD]: link } : {};
}
