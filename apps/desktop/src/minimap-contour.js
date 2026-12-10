import {
  MINIMAP_RADAR,
  MINIMAP_TWIPS,
  minimapContourBandFrames,
  minimapContourPlan,
  minimapContourTiers,
  minimapOpacityToAlpha,
} from "@modovik/minimap-contract";
import {
  definePolygonsShape,
  defineSprite,
  placeObject2,
  solidColor,
} from "./scaleform-swf.js";
import {
  MINIMAP_VITAL_TIERS,
  framesSprite,
  tierWrapper,
} from "./minimap-vital-icons.js";

/*
 * Полосы HP и брони по контуру формы карты в minimap.gfx (07.12.2026, договор — `packages/minimap-contract/contour.js`).
 *
 * Устройство — как у значков-шкал (`minimap-vital-icons.js`): лента стороны — спрайт из готовых кадров (кадр 1 пуст,
 * кадр 1 + n — лента «заполнена на n шагов из 100»), на изменение запаса одна команда `gotoAndStop`. Цвет — не в
 * фигурах (они белые), а на месте ступени: обычный, средний и малый запас, виден тот, чей порог сейчас (`vitalIconCode`
 * ставит кадр и видимость ступеней). Малая ступень мигает (`tierWrapper`), если включено мигание при малом запасе.
 *
 * Где: только в малом радаре (`frame.scale === 1`), в спрайте полос — тот, что игра прячет и показывает целиком.
 * Координаты — точки сцены в твипах: спрайт полос стоит в контейнере без сдвига. Штатные `healthBar` / `armourBar` и их
 * подложки в малом радаре остаются под своими именами пустыми (игра их тянет и красит — ей есть что). Развёрнутый
 * радар — с прямыми полосами под картой, как в игре.
 */

/** Имена лент в спрайте полос (свои: игра их не ищет). */
export const MINIMAP_CONTOUR_INSTANCES = Object.freeze({
  health: "astralHealthContour",
  armour: "astralArmourContour",
});

/** Глубины лент в спрайте полос: над подложками и заливками штатных полос, под цифрами (20) и значками (22, 23). */
export const MINIMAP_CONTOUR_DEPTHS = Object.freeze({ health: 17, armour: 18 });

const SIDES = Object.freeze({
  health: Object.freeze({
    value: "currentHealthValue",
    previous: "previousHealthValue",
    method: "SET_PLAYER_HEALTH",
  }),
  armour: Object.freeze({
    value: "currentArmourValue",
    previous: "previousArmourValue",
    method: "SET_PLAYER_ARMOUR",
  }),
});

const rgbOf = (hex) =>
  [1, 3, 5].map(
    (at) => Number.parseInt(String(hex).slice(at, at + 2), 16) || 0,
  );

/** Подложка в виде игры — тёмный тон цвета полосы (серая 204 с прозрачностью 50 %, окрашенная игрой, как `minimapTrackColor` окна). */
const gameTrack = (hex) => ({
  rgb: rgbOf(hex).map((channel) => Math.max(0, Math.min(255, channel - 51))),
  alpha: 127,
});

/**
 * Ленты проекта: по стороне — лента договора, ступени и всё, что нужно дописке в ActionScript (`vitalIconCode`), либо
 * `null` (структура не «По контуру карты»).
 * @param {object} configuration `normalizeMinimapLayout(...)`
 */
export function minimapContourSidePlans(configuration) {
  const plan = minimapContourPlan(configuration);
  if (!plan || !plan.bands.length) return null;
  const { effects } = configuration;
  return {
    thickness: plan.thickness,
    sides: plan.bands.map((band) => {
      const key = band.side;
      const tiers = minimapContourTiers(effects, key);
      return {
        key,
        band,
        instance: MINIMAP_CONTOUR_INSTANCES[key],
        depth: MINIMAP_CONTOUR_DEPTHS[key],
        steps: 100,
        ...tiers,
        ...SIDES[key],
      };
    }),
  };
}

/**
 * Ленты в спрайт полос малого радара: теги размещения (по одному на сторону).
 * `radar` — радар малого кадра файла в твипах (`model.small.radar`): у штатного фильма это радар договора ×20, и
 * лента стоит без преобразования; у чужой базы точки договора переносятся на её радар.
 * @param {{ plans: ReturnType<typeof minimapContourSidePlans>, effects: object, radar?: { x: number, y: number, width: number, height: number }, allocate: Function, definitions: Buffer[] }} input
 */
export function contourPlacements({
  plans,
  effects,
  radar = null,
  allocate,
  definitions,
}) {
  if (!plans) return [];
  const sx = radar ? radar.width / (MINIMAP_RADAR.width * MINIMAP_TWIPS) : 1;
  const sy = radar ? radar.height / (MINIMAP_RADAR.height * MINIMAP_TWIPS) : 1;
  const tx = radar ? radar.x - MINIMAP_RADAR.x * MINIMAP_TWIPS * sx : 0;
  const ty = radar ? radar.y - MINIMAP_RADAR.y * MINIMAP_TWIPS * sy : 0;
  const stock =
    Math.abs(sx - 1) < 1e-6 &&
    Math.abs(sy - 1) < 1e-6 &&
    Math.abs(tx) < 0.5 &&
    Math.abs(ty) < 0.5;
  const matrix = stock
    ? {}
    : {
        matrix: {
          a: sx,
          b: 0,
          c: 0,
          d: sy,
          tx: Math.round(tx),
          ty: Math.round(ty),
        },
      };
  const fillAlpha = minimapOpacityToAlpha(effects.barOpacity);
  const custom = effects.trackMode === "custom";
  const white = [255, 255, 255, 255];
  return plans.sides.map((side) => {
    const shapes = minimapContourBandFrames(side.band, plans.thickness);
    const framesId = framesSprite(shapes, allocate, definitions, MINIMAP_TWIPS);
    const children = [];
    const track = custom
      ? {
          rgb: rgbOf(effects.trackColor),
          alpha: minimapOpacityToAlpha(effects.trackOpacity),
        }
      : gameTrack(side.colours.normal);
    const trackContours = shapes.track
      .map((contour) =>
        contour.map(([x, y]) => [x * MINIMAP_TWIPS, y * MINIMAP_TWIPS]),
      )
      .filter((contour) => contour.length >= 3);
    if (trackContours.length && track.alpha > 0) {
      const [trackId] = allocate(1);
      definitions.push(definePolygonsShape(trackId, trackContours, white));
      children.push(
        placeObject2({
          depth: 1,
          characterId: trackId,
          cxform: solidColor(track.rgb, track.alpha),
        }),
      );
    }
    side.tiers.forEach((tier, at) => {
      const wrapperId = tierWrapper(
        framesId,
        side.blink && tier === "low",
        allocate,
        definitions,
      );
      children.push(
        placeObject2({
          depth: 2 + at,
          characterId: wrapperId,
          name: MINIMAP_VITAL_TIERS[tier],
          cxform: solidColor(rgbOf(side.colours[tier]), fillAlpha),
        }),
      );
    });
    const [containerId] = allocate(1);
    definitions.push(defineSprite(containerId, children));
    return placeObject2({
      depth: side.depth,
      characterId: containerId,
      name: side.instance,
      ...matrix,
    });
  });
}
