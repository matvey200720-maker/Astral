/*
 * Что лежит под рамкой обложки мини-карты части редукса (владелец 26.11.2026: «как у игрока»).
 *
 * Обложка показывает то, что увидит игрок, поставивший эту часть:
 *   1. в той же сборке (тот же пост, тот же редукс, та же версия) есть карта автора — под рамкой её векторные плитки радара;
 *   2. карты автора той же сборки нет — штатный радар игры (`part-covers.js: stockRadarTiles`);
 *   3. серый образец (`minimap-radar-field.png`) и плитки чужого поста под рамку не идут никогда: нечего честно показать — обложка не рисуется,
 *      отказ с причиной в журнале печи (правило репозитория «не рисовать образец»).
 *
 * Выбор не зависит от окна и игры: плитки и их чтение приходят снаружи, здесь только решение «чьи плитки и почему».
 */

const SAY = Object.freeze({
  noGame: "штатный радар игры не прочитан: печь без игры (--game и --keys), карты автора той же сборки нет, образец под рамку не ставится",
  noStock: "штатный радар игры не прочитан: в x64e.rpf нет плиток minimap.rpf, образец под рамку не ставится",
  skipped: "плитки не взяты: ",
});

const trimmed = (value) => String(value ?? "").trim();
const named = (id) => `«${id}»`;

/** Ключ поста заявки: у частей одного поста он один (`origin.group`, без него — ссылка на пост). */
const postOf = (document) => trimmed(document?.origin?.group || document?.origin?.url);
const reduxOf = (document) => trimmed(document?.domain?.anatomy?.redux).toLowerCase();
/** Ключи версий редукса (`domain.anatomy.variants`): у части без меток версий их нет. */
const versionsOf = (document) => new Set((document?.domain?.anatomy?.variants || []).map((variant) => trimmed(variant?.key)).filter(Boolean));

const no = (why) => ({ same: false, why });

/**
 * Лежит ли носитель плиток в той же сборке, что и часть: тот же пост, тот же редукс, пересекающаяся версия.
 * Пост сверяется по меткам заявок; нет метки хотя бы у одной — носитель берётся, только если он в той же партии «Входящих» (партию собирает один разбор одного поста).
 * @param {object} own `draft.json` части мини-карты
 * @param {object|null} carrier `draft.json` носителя («Большая карта»); `null` — носитель не нашёлся
 * @param {{ id?: string, inBatch?: boolean }} [where] имя носителя и признак «лежит в той же партии»
 * @returns {{ same: true } | { same: false, why: string }}
 */
export function sameBuildVerdict(own, carrier, { id = "", inBatch = false } = {}) {
  if (!carrier) return no(`носитель ${named(id)} не найден во «Входящих»`);
  const mine = postOf(own);
  const theirs = postOf(carrier);
  if (mine && theirs && mine !== theirs) return no(`карта ${named(id)} из чужого поста`);
  if (!(mine && theirs) && !inBatch) return no(`карта ${named(id)} в соседней партии, общий пост не доказан`);
  const redux = reduxOf(own);
  const theirRedux = reduxOf(carrier);
  if (redux && theirRedux && redux !== theirRedux) return no(`карта ${named(id)} другого редукса`);
  const versions = versionsOf(own);
  const theirVersions = versionsOf(carrier);
  if (versions.size > 0 && theirVersions.size > 0 && ![...versions].some((key) => theirVersions.has(key))) return no(`карта ${named(id)} другой версии редукса`);
  return { same: true };
}

const refusal = (text, why) => new Error(why ? `${text}; ${SAY.skipped}${why}` : text);

/**
 * Плитки радара под рамкой мини-карты части: карта автора той же сборки либо радар игры; иначе — ошибка с причиной (обложка не рисуется).
 * @param {object} input
 * @param {object} input.document `draft.json` части
 * @param {{ from: string }|null} input.link ссылка части на карту автора (`domain.minimap.radarTiles`) или `null`
 * @param {{ document: object, inBatch: boolean }|null} input.carrier носитель по ссылке (его `draft.json`) или `null`, если не нашёлся
 * @param {() => Promise<{ name: string, bytes: Uint8Array }[]>} input.authorTiles плитки автора по ссылке
 * @param {() => Promise<{ name: string, bytes: Uint8Array }[]|null>} input.stockTiles штатные плитки игры; `null` — игры нет
 * @param {() => Promise<{ zoom?: number, tilt?: number }|null>} [input.authorSettings] настройки радара карты автора (`minimap.ymt` той же ссылки); не передан или `null` — без них
 * @returns {Promise<{ tiles: object[], source: "author"|"game", skipped: string, settings: { zoom?: number, tilt?: number }|null }>} `skipped` — почему ссылка не взята (пусто, если не мешала);
 * `settings` — настройки автора, только когда плитки взяты у автора (у радара игры они штатные и не нужны)
 */
export async function chooseMinimapRadar({ document, link, carrier, authorTiles, authorSettings, stockTiles }) {
  let why = "";
  if (link) {
    const id = String(link.from || "");
    const verdict = sameBuildVerdict(document, carrier?.document ?? null, { id, inBatch: carrier?.inBatch === true });
    if (verdict.same) {
      const tiles = await authorTiles();
      if (tiles.length > 0) return { tiles, source: "author", skipped: "", settings: (await authorSettings?.()) ?? null };
      throw new Error(`карта автора той же сборки (${named(id)}) есть, но плитки не прочитались: обложка не рисуется, радар игры и образец их не заменяют`);
    }
    why = verdict.why;
  }
  const stock = await stockTiles();
  if (stock === null) throw refusal(SAY.noGame, why);
  if (stock.length === 0) throw refusal(SAY.noStock, why);
  return { tiles: stock, source: "game", skipped: why ? `${SAY.skipped}${why}` : "", settings: null };
}
