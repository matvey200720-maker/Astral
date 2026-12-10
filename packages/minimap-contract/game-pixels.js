import {
  MINIMAP_DEFAULT_ICON_SIZE,
  MINIMAP_DEFAULT_NUMBER_SIZE,
  MINIMAP_EDITOR_UNITS,
  MINIMAP_FRONTEND_STOCK,
  MINIMAP_ICON_SIZE_LIMITS,
  MINIMAP_NUMBER_SIZE_LIMITS,
  MINIMAP_RADAR,
  MINIMAP_SCENE,
  minimapGameScreen,
  minimapScreenRect,
} from "./index.js";
import { VITAL_NUMBER_DIGIT } from "./vital-icons.js";

/*
 * Размеры мини-карты в пикселях игры (09.12.2026, жалоба владельца: «на GTA 5 RP значки и цифры HP очень маленькие, а в
 * мастерской нормальные»).
 *
 * В проекте всё хранится долями: кадр мини-карты — доли экрана, элементы — доли радара, значок и кегль — единицы
 * редактора (360 на ширину радара). Игра раскладывает кадр так же (`gameEntryRect`), поэтому окно и игра сходятся на любом
 * разрешении — но «одинаково» не значит «одного размера на глаз»: окно показывает радар крупным планом (радар-вкладки
 * растягивают его на всю сцену), а в игре кадр мини-карты — это 384 × 272 пикселя на 2560 × 1440 и 288 × 204 на 1920 × 1080.
 * Единица редактора там — 1 пиксель на 1440p, 0,75 на 1080p, 1,5 на 2160p. Эта часть контракта считает число, которое видит
 * игрок: сторону значка и высоту цифр в пикселях его экрана. Окно показывает его у ползунка, а тест держит таблицу.
 */

/**
 * Ниже этих высот значок и цифры в игре читаются плохо: цифры — высота заглавной цифры в пикселях экрана, значок — его
 * сторона. Это порог для предупреждения в окне, а не размер игры и не замер: меньше 8 px цифры из трёх знаков
 * (запас «100») на экране сливаются в пятно. Решает вкус, поэтому порог один и лежит здесь, а не в окне.
 */
export const MINIMAP_LEGIBLE_PIXELS = Object.freeze({
  digitHeight: 8,
  iconSide: 12,
});

/** Разрешения для таблицы «как это выглядит у игрока». */
export const MINIMAP_REFERENCE_RESOLUTIONS = Object.freeze([
  Object.freeze({ width: 1280, height: 720 }),
  Object.freeze({ width: 1920, height: 1080 }),
  Object.freeze({ width: 2560, height: 1440 }),
  Object.freeze({ width: 3840, height: 2160 }),
]);

const finite = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const clampNumber = (value, [low, high], fallback) =>
  Math.min(high, Math.max(low, finite(value, fallback)));

/**
 * Разрешение экрана: целые положительные ширина и высота, иначе 1920 × 1080 (так игра и считает без данных о мониторе).
 */
export function minimapGameResolution(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const width = Math.round(finite(source.width, 0));
  const height = Math.round(finite(source.height, 0));
  return width >= 320 && height >= 240
    ? { width, height }
    : { width: 1920, height: 1080 };
}

/**
 * Масштаб кадра мини-карты на экране игрока.
 *
 * @param {object} options
 * @param {object} [options.placement] положение мини-карты (`normalizeMinimapPlacement`)
 * @param {{width:number,height:number}} [options.resolution] разрешение монитора
 * @param {number|string} [options.aspect] форма экрана игры (число или имя); по умолчанию — форма монитора
 * @param {number} [options.inset] безопасная зона игры
 * @param {object} [options.stock] штатные записи frontend.xml
 * @returns {{
 *   resolution: {width:number,height:number},
 *   frame: {left:number,top:number,width:number,height:number},
 *   pxPerPoint: {x:number,y:number},
 *   pxPerUnit: {x:number,y:number},
 * }} `frame` — в пикселях, `pxPerPoint` — на точку сцены, `pxPerUnit` — на единицу редактора.
 */
export function minimapGameScale({
  placement,
  resolution,
  aspect,
  inset,
  stock = MINIMAP_FRONTEND_STOCK,
} = {}) {
  const size = minimapGameResolution(resolution);
  const screen = minimapGameScreen({
    aspect: aspect ?? size.width / size.height,
    inset,
  });
  const rect = minimapScreenRect(placement, stock, screen);
  const frame = {
    left: rect.left * size.width,
    top: rect.top * size.height,
    width: rect.width * size.width,
    height: rect.height * size.height,
  };
  const pxPerPoint = {
    x: frame.width / MINIMAP_SCENE.width,
    y: frame.height / MINIMAP_SCENE.height,
  };
  /* Единица редактора — 1/360 ширины радара, а радар — часть сцены. */
  const pointsPerUnit = MINIMAP_RADAR.width / MINIMAP_EDITOR_UNITS;
  return {
    resolution: size,
    frame,
    pxPerPoint,
    pxPerUnit: {
      x: pxPerPoint.x * pointsPerUnit,
      y: pxPerPoint.y * pointsPerUnit,
    },
  };
}

/**
 * Что игрок увидит при значке `iconSize` и цифрах `numberSize` (единицы редактора) на этом экране.
 *
 * Значок — квадрат, его сторона — по меньшему из двух масштабов (как у `minimapIconRect`); у растянутой формы кадра x и y
 * разные, поэтому цифры меряем по высоте (`y`): кегль задаёт высоту, ширина знака идёт за ним.
 *
 * @returns {{
 *   scale: ReturnType<typeof minimapGameScale>,
 *   icon: {units:number, side:number, legible:boolean, minUnits:number},
 *   digits: {units:number, font:number, capHeight:number, threeDigitWidth:number, legible:boolean, minUnits:number},
 *   legible: boolean,
 * }}
 */
export function minimapGamePixels({
  iconSize = MINIMAP_DEFAULT_ICON_SIZE,
  numberSize = MINIMAP_DEFAULT_NUMBER_SIZE,
  ...scaleOptions
} = {}) {
  const scale = minimapGameScale(scaleOptions);
  const iconUnits = clampNumber(
    iconSize,
    MINIMAP_ICON_SIZE_LIMITS,
    MINIMAP_DEFAULT_ICON_SIZE,
  );
  const numberUnits = clampNumber(
    numberSize,
    MINIMAP_NUMBER_SIZE_LIMITS,
    MINIMAP_DEFAULT_NUMBER_SIZE,
  );
  const iconPerUnit = Math.min(scale.pxPerUnit.x, scale.pxPerUnit.y);
  const iconSide = iconUnits * iconPerUnit;
  const font = numberUnits * scale.pxPerUnit.y;
  const capHeight = font * VITAL_NUMBER_DIGIT.height;
  const icon = {
    units: iconUnits,
    side: iconSide,
    legible: iconSide >= MINIMAP_LEGIBLE_PIXELS.iconSide,
    minUnits: Math.ceil(MINIMAP_LEGIBLE_PIXELS.iconSide / iconPerUnit - 1e-9),
  };
  const digits = {
    units: numberUnits,
    font,
    capHeight,
    /* «100» — самое широкое число запаса: три знака. */
    threeDigitWidth:
      3 * VITAL_NUMBER_DIGIT.width * numberUnits * scale.pxPerUnit.x,
    legible: capHeight >= MINIMAP_LEGIBLE_PIXELS.digitHeight,
    minUnits: Math.ceil(
      MINIMAP_LEGIBLE_PIXELS.digitHeight /
        (VITAL_NUMBER_DIGIT.height * scale.pxPerUnit.y) -
        1e-9,
    ),
  };
  return { scale, icon, digits, legible: icon.legible && digits.legible };
}

/** Строки таблицы: те же значок и цифры на каждом разрешении из `MINIMAP_REFERENCE_RESOLUTIONS`. */
export function minimapGamePixelsTable(options = {}) {
  return MINIMAP_REFERENCE_RESOLUTIONS.map((resolution) => ({
    resolution,
    ...minimapGamePixels({ ...options, resolution, aspect: undefined }),
  }));
}
