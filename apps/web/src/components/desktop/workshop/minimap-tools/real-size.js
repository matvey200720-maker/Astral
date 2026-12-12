import { MINIMAP_REFERENCE_RESOLUTIONS } from "@modovik/minimap-contract/game-pixels";

/*
 * «Экран игры» (09.12.2026 как «1:1 в игре»; с 12.12.2026 — весь экран): разрешение экрана игры и числа к нему.
 *
 * GTA ставит мини-карту, полосы, цифры и значки долями экрана (`gameEntryRect`: frontend.xml и безопасная зона) и растягивает фильм карты
 * на эту рамку. Поэтому на одной форме экрана картинка на 1080p, 1440p и 4K одна и та же, а пикселей в ней больше — кадр мастерской
 * показывает весь экран, вписанный в окно, и называет эти пиксели числом (`screenMapPixels`). Показывать экран пиксель в пиксель
 * и прокручивать к карте больше нечего: человеку нужен весь экран, с прицелом на месте (владелец, 12.12.2026).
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
 * Кадр мини-карты в пикселях игры и его доля ширины экрана. `rect` — кадр на холсте `design` (так он нарисован), доли экрана
 * те же на любом разрешении; пиксели — доли, умноженные на разрешение. Расчёт тот же, что у `minimapGameScale`.
 *
 * @param {{rect:{width:number,height:number}, design:{width:number,height:number}, resolution:{width:number,height:number}}} sizes
 * @returns {{width:number,height:number,percent:number}}
 */
export function screenMapPixels({ rect, design, resolution }) {
  const share = rect.width / design.width;
  return {
    width: Math.round(share * resolution.width),
    height: Math.round((rect.height / design.height) * resolution.height),
    percent: Math.round(share * 100),
  };
}

/** Подпись разрешения: «2560×1440». */
export const realViewSizeText = (resolution) =>
  `${resolution.width}×${resolution.height}`;

/**
 * Вид по умолчанию, пока человек не выбирал (ведущая, 10.12.2026): «Экран игры», когда разрешение игры известно — прочитано из
 * settings.xml или указано в проекте («Разрешение игры»); иначе «Крупно»: экран 1920 × 1080 наугад ничего не доказывает.
 *
 * @param {{width?:number|null,height?:number|null}|null} screenInfo экран игры для окна (`projectScreenInfo`)
 */
export const realViewByDefault = (screenInfo) =>
  Number(screenInfo?.width) > 0 && Number(screenInfo?.height) > 0;

/** «Экран игры» к инструменту применим, когда радар показан малым видом и инструмент не рисует на нём мышью (тексты) и не про GPS. */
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
