// Основа, к которой возвращают архив в режиме «оригинал», и порядок в записи
// ресурса после возврата.

// Поля записи, которые в режиме «оригинал» снова указывают на копию «до Astral».
const REBASED_FIELDS = ["base", "compositionBase", "original"];

const hasStockCopy = (resource) => Boolean(resource?.pristine?.exists);

/* Метка проверки копии на записи Astral (`pristine-astral.js`). Меняется, когда проверка начинает решать иначе. */
export const ASTRAL_AUDIT_FORMAT = 1;

export function originalRestoreBaseline(resource) {
  return hasStockCopy(resource) ? resource.pristine : resource?.original;
}

/**
 * Копия возврата — неочищенный `original` с известными записями Astral (`carried`: очистка основы не прошла), ещё не вылеченный
 * (`pristine-astral.js` снимает с него копию «до Astral» при перебазировании и возврате). Как «игру до Astral» её не отдают (режим Rockstar).
 */
export function restoreCopyCarriesAstral(resource) {
  if (hasStockCopy(resource)) return false;
  const original = resource?.original;
  return Boolean(
    original?.exists &&
    original.withoutAstral !== true &&
    original.astralAudit !== ASTRAL_AUDIT_FORMAT &&
    Array.isArray(original.carried) &&
    original.carried.length > 0,
  );
}

export function settleResourceAfterRestore(resource, mode) {
  resource.layers = [];
  if (mode !== "original") return;

  const stock = resource.pristine;
  if (stock?.exists) {
    for (const field of REBASED_FIELDS) resource[field] = { ...stock };
    // Чистая база, не проверенная лаунчером, больше не соответствует архиву.
    if (resource.clean?.verified !== true) {
      resource.clean = { ...stock, verified: false };
    }
  }
  delete resource.pristine;
}

/**
 * Отпечатки архива «до Astral»: копия `pristine` и её прежний отпечаток до лечения сдвига (`healedFrom`, `pristine-shift.js`), потом `original`.
 * Байты прежней копии в игре — по-прежнему возврат к игре «до Astral» (так откатывает Rockstar Games Launcher), а не новая версия игры.
 * `first` — как было: копия `pristine`, если она есть, иначе `original`.
 */
export function preAstralHashes(resource, { first = false } = {}) {
  const pristine = [
    resource?.pristine?.sha256,
    resource?.pristine?.healedFrom,
  ].filter(Boolean);
  const original = resource?.original?.sha256 ? [resource.original.sha256] : [];
  if (first) return pristine.length ? pristine : original;
  return [...new Set([...pristine, ...original])];
}
