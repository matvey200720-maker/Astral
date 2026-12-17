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
  /* мини-карта */
  minimap: Object.freeze(["minimap"]),
  /* большая карта */
  largeMap: Object.freeze(["large-map"]),
  /* мегамолл */
  megaMall: Object.freeze(["mega-mall"]),
  /* места с кадром места (владелец, 16.12.2026: «арена, маппинг, мегамоллы, ашаны, интерьеры магазинов»): ангар, интерьеры, остановки, банкоматы, Ашан, завод */
  places: Object.freeze(["hangar", "interior", "busstops", "atms", "ashan", "factory"]),
  /* остальной маппинг — слайдом только с настоящим кадром (`FRAME_ONLY_SLOTS`): у большинства обложек модель или схема на тёмной сцене мастерской */
  mapping: Object.freeze(["mapping", "lights", "wallbang", "billboards", "banners", "flags", "schedule", "vinewood"]),
});

const CARD_SLOTS = new Set(Object.values(REDUX_CARD_KINDS).flat());

/** Получает ли часть с таким слотом карточку на странице редукса. */
export const hasReduxCard = (slot) => CARD_SLOTS.has(String(slot ?? ""));

/*
 * Оптимизация карточки в ленте редукса не получает (владелец, 16.12.2026: «оптимизация должна быть только в составе редукса без карточки»): только строкой
 * в «Составе» со своей галочкой и «Изменить». Её отдельная карточка в каталоге — как была. Прежде (01.12 и 11.12.2026) у неё был слайд: картинка или плитка программы.
 */

/*
 * Пиксели здесь не читаются: решают слот части, подпись, которую ставит печь обложек, и короткий список снятых впустую кадров.
 */

/* Слоты, чья обложка — знак на пустом фоне: значки с цифрами быстрого входа, пунктир звука, нитки зон, радар на чёрном экране. */
const SIGN_SLOTS = new Set(["fast-entry", "weapon-sounds", "msl-zones", "minimap-position"]);

/* Настоящий кадр (из игры или из обзора) у такого слота — уже не знак: переснятая часть вернётся в ленту сама. */
const REAL_FRAMES = new Set(["game-frame", "video-frame"]);

/*
 * Маппинг идёт слайдом только с настоящим кадром (из игры или из обзора): обложка без происхождения или отрисовка мастерской у этих слотов — модель, значки
 * или схема на тёмной сцене (снимок каталога 12.12.2026: так почти все), а не место в игре. Перепечённая кадром часть вернётся в ленту сама.
 */
const FRAME_ONLY_SLOTS = new Set(REDUX_CARD_KINDS.mapping);

/*
 * Подпись, что печь помещений (`apps/desktop/src/redux-interior-cover.js`, `INTERIOR_COVER_CAPTION`) ставит обложке комнаты, снятой изнутри: модели автора и игры,
 * без света игры. Происхождение у такой обложки `render` или пустое, но это место изнутри, а не модель на чёрном — у слотов маппинга (магазины) она идёт слайдом
 * (16.12.2026). Общего для окна и печи места у подписей обложек нет: строка здесь, сторож в `slide-rules.test.jsx` сверяет её с печью буква в букву.
 */
export const INTERIOR_COVER_CAPTION = "Интерьер собран из моделей автора и игры; света игры на кадре нет";

/*
 * Подписи обложек, что сами называют кадр пустым: строки печи (`apps/desktop/src/*-cover.js`, `cover-stage.js`) и прежних выпусков каталога —
 * сверяются буква в букву.
 */
export const REFUSED_CAPTIONS = Object.freeze({
  "Автор убрал эффект попадания": "empty",
  "Мини-карта стоит там же и такого же размера, как в игре: файл автора её не двигает": "unchanged",
  "Шрифты в файле автора те же, что в игре — образец набран глифами файла": "unchanged",
  "Небо под таймциклом автора, облака игры: в его файле облака те же, что в игре": "no-horizon",
  "Облака в файле автора те же, что в игре": "unchanged",
  /* Листы текстур облаков на чёрном: печь их больше не рисует, подписи — у карточек прежних выпусков. */
  "Облака: листы плотности из файла автора, изменённые против игры (светлее — гуще)": "swatches",
  "Облака в файле автора те же, что в игре: листы плотности из файла (светлее — гуще)": "swatches",
  "Облака: листы плотности из файла автора (светлее — гуще)": "swatches",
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
 * Почему картинку части нельзя ставить слайдом: `"blank" | "sign" | "no-frame" | "empty" | "unchanged" | "no-horizon" | "swatches" | "not-a-frame" | "repeat"`,
 * или `""` — можно. Живой кадр части (ролик, петля) этим правилом не проверяется.
 */
export function slideRefusal(part, src = "") {
  if (BLANK_FRAMES.some((name) => String(src).includes(name))) return "blank";
  const caption = String(part?.coverCaption ?? "").trim();
  if (Object.hasOwn(REFUSED_CAPTIONS, caption)) return REFUSED_CAPTIONS[caption];
  if (SIGN_SLOTS.has(part?.catalogSlot) && !REAL_FRAMES.has(originKindOf(part))) return "sign";
  if (FRAME_ONLY_SLOTS.has(part?.catalogSlot) && !REAL_FRAMES.has(originKindOf(part)) && caption !== INTERIOR_COVER_CAPTION) return "no-frame";
  return "";
}
