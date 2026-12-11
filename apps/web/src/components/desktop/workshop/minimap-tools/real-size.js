import { MINIMAP_REFERENCE_RESOLUTIONS } from "@modovik/minimap-contract/game-pixels";

/*
 * Вид «1:1 в игре» (09.12.2026, 1.0.30): радар, значки и цифры в настоящих пикселях экрана игры.
 *
 * Кадр мастерской вписывает экран игры в окно: 2560 × 1440 сжимается примерно втрое, а радар-вкладки растягивают радар на всю
 * сцену, и значок, который в игре 15 px, в окне выглядит крупным. Доли везде одни и те же, поэтому окно не врёт, но глазу нужен
 * тот же размер, что у игрока. Этот вид кладёт экран игры в окно без сжатия: один пиксель игры — один пиксель экрана
 * (на экране с масштабом ОС, 125 % например, — столько CSS-пикселей, сколько нужно, чтобы физический пиксель остался один).
 * Чему равен пиксель на мониторе в сантиметрах, окно не знает и не говорит: размер на глаз зависит от самого монитора.
 */

/** Разрешения, которые предлагает вид: те же, по которым считается таблица «как это выглядит у игрока». */
export const REAL_VIEW_RESOLUTIONS = Object.freeze(
  MINIMAP_REFERENCE_RESOLUTIONS.map((resolution) =>
    Object.freeze({
      id: `${resolution.width}x${resolution.height}`,
      width: resolution.width,
      height: resolution.height,
      form: "16:9",
    }),
  ),
);

/** Поля вокруг экрана в прокручиваемой области (CSS px): сверху — под органы кадра. */
export const REAL_VIEW_PAD = Object.freeze({
  left: 24,
  top: 64,
  right: 24,
  bottom: 24,
});

const finite = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

/** Масштаб экрана ОС: число больше нуля, иначе 1. */
export function realViewRatio(ratio) {
  const number = finite(ratio, 1);
  return number > 0 ? Math.min(number, 8) : 1;
}

/**
 * Размер экрана игры в окне, CSS px: ширина и высота разрешения, поделённые на масштаб ОС.
 *
 * @param {{width:number,height:number}} resolution разрешение экрана игры
 * @param {number} [ratio] `window.devicePixelRatio`
 */
export function realScreenBox(resolution, ratio = 1) {
  const scale = realViewRatio(ratio);
  const width = Math.max(1, finite(resolution?.width, 1920));
  const height = Math.max(1, finite(resolution?.height, 1080));
  return { width: width / scale, height: height / scale, scale };
}

/**
 * Куда прокрутить область, чтобы кадр мини-карты встал в её середину: `frame` — доли экрана, `box` — размер экрана в окне,
 * `viewport` — размер видимой области. Не выходит за край содержимого.
 */
export function realScrollTarget({
  frame,
  box,
  viewport,
  pad = REAL_VIEW_PAD,
}) {
  const contentWidth = pad.left + box.width + pad.right;
  const contentHeight = pad.top + box.height + pad.bottom;
  const centerX = pad.left + (frame.left + frame.width / 2) * box.width;
  const centerY = pad.top + (frame.top + frame.height / 2) * box.height;
  const clamp = (value, max) => Math.min(Math.max(0, value), Math.max(0, max));
  return {
    left: Math.round(
      clamp(centerX - viewport.width / 2, contentWidth - viewport.width),
    ),
    top: Math.round(
      clamp(centerY - viewport.height / 2, contentHeight - viewport.height),
    ),
  };
}

/** Подпись разрешения: «2560×1440». */
export const realViewSizeText = (resolution) =>
  `${resolution.width}×${resolution.height}`;

/**
 * Вид по умолчанию, пока человек не выбирал (ведущая, 10.12.2026): «1:1», когда разрешение игры известно — прочитано из settings.xml
 * или указано в проекте («Разрешение игры»); иначе «Крупно»: экран 1920 × 1080 наугад в настоящих пикселях ничего не доказывает.
 *
 * @param {{width?:number|null,height?:number|null}|null} screenInfo экран игры для окна (`projectScreenInfo`)
 */
export const realViewByDefault = (screenInfo) =>
  Number(screenInfo?.width) > 0 && Number(screenInfo?.height) > 0;

/** Вид «1:1» к инструменту применим, когда радар показан малым видом и инструмент не рисует на нём мышью (тексты) и не про GPS. */
export function realViewAvailable({ tool, bigView = false, placing = false }) {
  if (bigView || placing) return false;
  return tool !== "text" && tool !== "gps";
}

/**
 * Во сколько раз «Крупно» больше игры (замечание владельца к альфе 154, 10.12.2026: «почему на большом хпшки не как в игре»).
 * «Крупно» — то же изображение, что в игре, увеличенное равномерно: полосы, цифры и значки стоят долями радара. Глазу нужно число:
 * ширина радара в кадре (CSS px × масштаб ОС — физические пиксели) к ширине радара на экране игрока. Неизвестно — `null`.
 *
 * @param {{radarWidth:number, ratio?:number, gameRadarWidth:number}} sizes
 */
export function largeViewZoom({ radarWidth, ratio = 1, gameRadarWidth }) {
  const shown = finite(radarWidth, 0) * realViewRatio(ratio);
  const game = finite(gameRadarWidth, 0);
  return shown > 0 && game > 0 ? shown / game : null;
}

/** Увеличение для подписи: «3,8» (по языку окна), без лишних нулей; меньше 1,05 — «1». */
export function largeViewZoomText(zoom, language = "ru") {
  const value = zoom < 1.05 ? 1 : zoom;
  return new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(
    value,
  );
}
