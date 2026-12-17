/*
 * Поля заявки мини-карты, которые печь несёт окну-съёмщику: `domain.minimap.state` (здоровье и броня кадра) и `domain.minimap.spot` (место радара на карте мира).
 * Одна строгая проверка на двоих — печь (`cover-stage.js`) и белый список хозяина окна (`part-shooter.js`): окно — чужой код, лишнего в запросе не бывает.
 * Негодное значение — `null`, и поля в запросе нет.
 */

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

/** Здоровье и броня по шкале 0…100: число округляется и прижимается к краю, сторона без числа остаётся без значения; ничего пригодного — null. */
export function minimapStateOf(named) {
  if (!named || typeof named !== "object" || Array.isArray(named)) return null;
  const state = {};
  for (const side of ["health", "armor"]) {
    if (isNumber(named[side])) state[side] = Math.min(100, Math.max(0, Math.round(named[side])));
  }
  return Object.keys(state).length > 0 ? state : null;
}

/**
 * Число приближения радара автора (`fExteriorFootZoom` его `minimap.ymt`), которое печь несёт окну полем `radarZoom`: положительное конечное число; иначе null
 * и поля в запросе нет (охват штатный). Допустимый диапазон окно проверяет само (`minimap-radar-game-look.js: radarGameSpan`).
 */
export function minimapRadarZoomOf(value) {
  return isNumber(value) && value > 0 ? value : null;
}

/** Яркость тела маски радара автора (`radarmasksm` его `graphics.ytd`), 1…255: от неё зависит, насколько радар просвечивает. Иначе null — маска штатная. */
export function minimapRadarMaskOf(value) {
  return Number.isInteger(value) && value > 0 && value <= 255 ? value : null;
}

/**
 * Вид живой карточки, который перепечь не меняет (владелец 16.12.2026: «мне нравится, просто исправить баги»):
 *   • `layout` — вид с 26.11.2026: полосы по описанию файла (`MinimapCover`), строгий радар; фильм автора не исполняется;
 *   • `plain` — вид до 26.11.2026: то же, но радар без вида игры, стрелка своя.
 * Другое значение — null: кадр новой карточки.
 */
export const MINIMAP_KEPT_LOOKS = Object.freeze(["layout", "plain"]);
export const minimapKeptLookOf = (value) => (MINIMAP_KEPT_LOOKS.includes(value) ? value : null);

/**
 * Что хранит запись живой карточки (`ASTRAL_MINIMAP_KEPT`, JSON `{ "<id>": { look, spot } }`) или сама заявка (`domain.minimap`): вид и место радара.
 * Запись файла главнее: заявку перепечь собирает заново. Нечего хранить — пустой объект.
 */
export function keptMinimapOf(id, minimap, table) {
  const row = table && typeof table === "object" && Object.hasOwn(table, id) ? table[id] : null;
  const look = minimapKeptLookOf(row?.look) ?? minimapKeptLookOf(minimap?.look);
  const spot = minimapSpotOf(row?.spot) ?? minimapSpotOf(minimap?.spot);
  return { ...(look ? { look } : {}), ...(spot ? { spot } : {}) };
}

/** Место радара `{ x, y, width }` (метры карты мира): три конечных числа и ширина больше нуля, лишних полей нет; иначе null. */
export function minimapSpotOf(named) {
  if (!named || typeof named !== "object" || Array.isArray(named)) return null;
  const { x, y, width } = named;
  return [x, y, width].every(isNumber) && width > 0 ? { x, y, width } : null;
}
