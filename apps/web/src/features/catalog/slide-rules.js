/*
 * Какие карточки частей стоят в ленте страницы редукса. Два правила, оба при показе, поэтому действуют и на уже опубликованные карточки:
 *   1. карточка есть только у части готового вида (`REDUX_CARD_KINDS`);
 *   2. внутри готового вида пустая, одноцветная и повторная картинка не идёт (`slideRefusal`).
 * Часть без карточки ставится и настраивается как раньше: состав и установка этих правил не читают. Заменить убранную картинку нечем — карточки нет:
 * образец вместо кадра не рисуется.
 */

/*
 * Белый список карточек (владелец, 11.12.2026: «показывать карточки только готовых видов»): вид → слоты частей этого вида.
 * Вернуть вид — дописать строку.
 */
export const REDUX_CARD_KINDS = Object.freeze({
  /* эффекты попадания */
  hitEffects: Object.freeze(["hit-effects", "blood", "blood-effects", "blood-routing", "particle-effects", "effects-tables", "effects-core", "effects"]),
  /* трассеры */
  tracers: Object.freeze(["tracers", "tracer-bindings"]),
  /* килл-эффекты */
  killEffects: Object.freeze(["kill-effects"]),
  /* таймциклы */
  timecycle: Object.freeze(["timecycle"]),
  /* арены */
  arenas: Object.freeze(["arenas"]),
  /* дороги */
  roads: Object.freeze(["roads"]),
  /* растительность */
  vegetation: Object.freeze(["vegetation", "grass"]),
  /* прицел — обложка пока знак на тёмном фоне, не кадр игры; карточка остаётся (решение 11.12: пустой вид хуже) */
  crosshair: Object.freeze(["crosshair", "sniper-crosshair"]),
  /* оптимизация — со своей картинкой, а без неё с плиткой программы (`showsProgramSign`) */
  optimization: Object.freeze(["optimization", "redux-optimization", "optimization-world", "optimization-toggles"]),
  /* мини-карта */
  minimap: Object.freeze(["minimap"]),
  /* большая карта */
  largeMap: Object.freeze(["large-map"]),
  /* мегамолл */
  megaMall: Object.freeze(["mega-mall"]),
  /* цвет HUD */
  hudColour: Object.freeze(["hudcolor"]),
});

const CARD_SLOTS = new Set(Object.values(REDUX_CARD_KINDS).flat());

/** Получает ли часть с таким слотом карточку на странице редукса. */
export const hasReduxCard = (slot) => CARD_SLOTS.has(String(slot ?? ""));

/*
 * Оптимизация показывается так, как её показывает сама программа (владелец, 01.12.2026 и 11.12.2026): своя картинка части, а когда её нет —
 * плитка со значком вида или картинкой мастерской (`part-face.jsx: PartSign`, та же, что в «Составе» и на плитке каталога).
 */
const SIGN_TILE_SLOTS = new Set(REDUX_CARD_KINDS.optimization);

/** Идёт ли часть с таким слотом слайдом-плиткой программы, когда своей картинки у неё нет. */
export const showsProgramSign = (slot) => SIGN_TILE_SLOTS.has(String(slot ?? ""));

/*
 * Пиксели здесь не читаются: решают слот части, подпись, которую ставит печь обложек, и короткий список снятых впустую кадров.
 */

/* Слоты, чья обложка — знак на пустом фоне: значки с цифрами быстрого входа, пунктир звука, нитки зон, радар на чёрном экране. */
const SIGN_SLOTS = new Set(["fast-entry", "weapon-sounds", "msl-zones", "minimap-position"]);

/* Настоящий кадр (из игры или из обзора) у такого слота — уже не знак: переснятая часть вернётся в ленту сама. */
const REAL_FRAMES = new Set(["game-frame", "video-frame"]);

/*
 * Подписи обложек, что сами называют кадр пустым: строки печи (`apps/desktop/src/*-cover.js`, `cover-stage.js`) и прежних выпусков каталога —
 * сверяются буква в букву.
 */
export const REFUSED_CAPTIONS = Object.freeze({
  "Автор убрал эффект попадания": "empty",
  "Мини-карта стоит там же и такого же размера, как в игре: файл автора её не двигает": "unchanged",
  "Шрифты в файле автора те же, что в игре — образец набран глифами файла": "unchanged",
  "Небо под таймциклом автора, облака игры: в его файле облака те же, что в игре": "no-horizon",
  "Цвета интерфейса: слева из игры, справа из файла автора": "swatches",
  "Текстуры воды: слева из игры, справа из файла автора": "swatches",
  "Значок, а не кадр игры: модель в файле автора пуста, предмет в игре не рисуется": "not-a-frame",
  "Схема, а не кадр игры: автор убрал траву в закрашенных районах карты": "not-a-frame",
  /* Картинкой части стоит превью ролика редукса — оно уже есть в ленте слайдом YouTube. */
  "Превью обзора на YouTube": "repeat",
});

/* Снятые впустую (камера внутри стены — ровная заливка): имя файла на CDN — его sha256. Переснятый кадр получит другое имя. */
const BLANK_FRAMES = Object.freeze(["4d19e646281369f6bd712a968072276a1f1e0037caba50001c0a6aa134dbc37e"]);

const originKindOf = (part) => (typeof part?.coverOrigin === "string" ? part.coverOrigin : part?.coverOrigin?.kind) || "";

/**
 * Почему картинку части нельзя ставить слайдом: `"blank" | "sign" | "empty" | "unchanged" | "no-horizon" | "swatches" | "not-a-frame" | "repeat"`,
 * или `""` — можно. Живой кадр части (ролик, петля) этим правилом не проверяется.
 */
export function slideRefusal(part, src = "") {
  if (BLANK_FRAMES.some((name) => String(src).includes(name))) return "blank";
  const caption = String(part?.coverCaption ?? "").trim();
  if (Object.hasOwn(REFUSED_CAPTIONS, caption)) return REFUSED_CAPTIONS[caption];
  if (SIGN_SLOTS.has(part?.catalogSlot) && !REAL_FRAMES.has(originKindOf(part))) return "sign";
  return "";
}
