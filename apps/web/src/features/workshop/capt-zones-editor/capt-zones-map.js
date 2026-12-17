/*
 * Настоящая большая карта под обзором «Все зоны» (15.12.2026, слово владельца:
 * «поставить стандартную большую карту, которая в игре один к одному»).
 *
 * Плитки читает тот же путь, что у редактора «Большая карта» и установщика
 * карты (`loadWorldMapGameTiles`): плитки карты паузы из установки игры
 * человека и привязка атласа к миру (`atlas`: начало, плитка в метрах), которую
 * игра хранит рядом. Второго чтения здесь нет — только сборка в одну картинку:
 * весь атлас, 9 × 13,5 км, как большая карта в игре (поле вокруг зон не обрезано).
 *
 * Привязка одна на карту и зоны: рамка мира → доли атласа через `worldToMap`,
 * доли → точки плитки. Шайба зоны стоит на своих координатах мира, плоскость
 * карты — на координатах рамки, так что шайба оказывается на своём месте карты
 * без подгонки руками. Север вверху: верхний ряд плиток — север, `y` растёт вверх.
 *
 * Игры может не быть (браузер, нет установки, нет плиток). Это не ошибка:
 * ответ несёт причину, а кадр остаётся постановочной сценой с честной подписью.
 */

import {
  DEFAULT_ATLAS,
  atlasSize,
  normalizeAtlas,
  worldToMap,
} from "@modovik/vector-map";

/** Весь атлас: рамка заведомо шире мира, `mapSpan` обрежет её по краю карты игры. */
export const WHOLE_MAP = Object.freeze({
  west: -1e6,
  east: 1e6,
  south: -1e6,
  north: 1e6,
});
/** Сторона вырезанной картинки не больше этого (точек): видеокарты с потолком текстуры 4096 не ломаются. */
export const MAP_MAX_SIDE = 4096;
/** Площадь картинки не больше этого (точек): дальше память кадра растёт быстрее, чем виден выигрыш. */
export const MAP_MAX_PIXELS = 4_500_000;

/**
 * Рамка мира в долях атласа (u — слева направо, v — сверху вниз, 0…1) и сама рамка
 * после обрезки по краю атласа: карта не должна просить точек, которых у игры нет.
 */
export function mapSpan(rect, atlas) {
  const base = normalizeAtlas(atlas);
  const { width, height } = atlasSize(base);
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const corner = worldToMap({ x: rect.west, y: rect.north }, base);
  const opposite = worldToMap({ x: rect.east, y: rect.south }, base);
  const u0 = clamp(corner.u);
  const v0 = clamp(corner.v);
  const u1 = clamp(opposite.u);
  const v1 = clamp(opposite.v);
  return {
    u0,
    v0,
    u1,
    v1,
    rect: {
      west: base.originX + u0 * width,
      east: base.originX + u1 * width,
      north: base.originY - v0 * height,
      south: base.originY - v1 * height,
    },
  };
}

/** Мир под обзором по штатному атласу: земля с сеткой без игры лежит ровно там, где легла бы карта. */
export const DEFAULT_MAP_RECT = Object.freeze(
  mapSpan(WHOLE_MAP, DEFAULT_ATLAS).rect,
);

/** Размер вырезанной картинки и точек на метр: родной, но в потолках `MAP_MAX_SIDE` и `MAP_MAX_PIXELS`. */
export function mapOutput(span, atlas, nativePerMetre) {
  const base = normalizeAtlas(atlas);
  const whole = atlasSize(base);
  const metresWide = (span.u1 - span.u0) * whole.width;
  const metresHigh = (span.v1 - span.v0) * whole.height;
  if (!(metresWide > 0 && metresHigh > 0 && nativePerMetre > 0)) return null;
  const scale = Math.min(
    nativePerMetre,
    MAP_MAX_SIDE / Math.max(metresWide, metresHigh),
    Math.sqrt(MAP_MAX_PIXELS / (metresWide * metresHigh)),
  );
  return {
    pxPerMetre: scale,
    width: Math.max(1, Math.round(metresWide * scale)),
    height: Math.max(1, Math.round(metresHigh * scale)),
  };
}

/**
 * Где плитка ложится в вырез: кусок плитки (`s*`, в её точках) и место в картинке (`d*`).
 * `entry.rect` — доли атласа, как у плиток большой карты (`tileRect`); `source` — размер плитки в точках.
 * Края кусков округляются общей сеткой, чтобы между соседями не оставалось щелей.
 */
export function placeTile(entry, span, output, source) {
  const { u, v, width, height } = entry.rect;
  const u0 = Math.max(u, span.u0);
  const u1 = Math.min(u + width, span.u1);
  const v0 = Math.max(v, span.v0);
  const v1 = Math.min(v + height, span.v1);
  if (!(u1 > u0 && v1 > v0)) return null;
  const across = span.u1 - span.u0;
  const down = span.v1 - span.v0;
  const dx0 = Math.round(((u0 - span.u0) / across) * output.width);
  const dx1 = Math.round(((u1 - span.u0) / across) * output.width);
  const dy0 = Math.round(((v0 - span.v0) / down) * output.height);
  const dy1 = Math.round(((v1 - span.v0) / down) * output.height);
  if (dx1 <= dx0 || dy1 <= dy0) return null;
  return {
    sx: ((u0 - u) / width) * source.width,
    sy: ((v0 - v) / height) * source.height,
    sw: ((u1 - u0) / width) * source.width,
    sh: ((v1 - v0) / height) * source.height,
    dx: dx0,
    dy: dy0,
    dw: dx1 - dx0,
    dh: dy1 - dy0,
  };
}

/** Картинка плитки: растр из PNG игры, готовый к `drawImage` (`close` — отдать память). */
async function decodeTile(entry) {
  if (!entry?.href) return null;
  try {
    if (typeof createImageBitmap === "function") {
      const reply = await fetch(entry.href);
      const bitmap = await createImageBitmap(await reply.blob());
      return {
        image: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close?.(),
      };
    }
    if (typeof Image !== "function") return null;
    const image = new Image();
    image.src = entry.href;
    await image.decode();
    return {
      image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close() {},
    };
  } catch {
    return null;
  }
}

/**
 * Вырез карты: слой моря под слоем суши (порядок большой карты: иначе море закрасит остров).
 * `decode` и `createCanvas` подменяются в тестах; `null` — рисовать нечем.
 */
export async function cutMap(
  read,
  rect,
  { decode = decodeTile, createCanvas = defaultCanvas } = {},
) {
  const atlas = normalizeAtlas(read?.atlas);
  const span = mapSpan(rect, atlas);
  const layers = [...(read?.tiles || []), ...(read?.landTiles || [])];
  const decoded = [];
  try {
    for (const entry of layers)
      decoded.push({ entry, picture: await decode(entry) });
    const drawable = decoded.filter((item) => item.picture);
    if (!drawable.length) return null;
    /* Родная плотность — у самой подробной плитки: точек плитки на метр её ширины. */
    const whole = atlasSize(atlas);
    const native = Math.max(
      ...drawable.map(
        ({ entry, picture }) =>
          picture.width / (entry.rect.width * whole.width),
      ),
    );
    const output = mapOutput(span, atlas, native);
    if (!output) return null;
    const canvas = createCanvas(output.width, output.height);
    const context = canvas?.getContext?.("2d");
    if (!context) return null;
    let placed = 0;
    for (const { entry, picture } of drawable) {
      const at = placeTile(entry, span, output, {
        width: picture.width,
        height: picture.height,
      });
      if (!at) continue;
      context.drawImage(
        picture.image,
        at.sx,
        at.sy,
        at.sw,
        at.sh,
        at.dx,
        at.dy,
        at.dw,
        at.dh,
      );
      placed += 1;
    }
    if (!placed) return null;
    return {
      canvas,
      rect: span.rect,
      atlas,
      pxPerMetre: output.pxPerMetre,
      tiles: placed,
    };
  } finally {
    for (const { picture } of decoded) picture?.close?.();
  }
}

function defaultCanvas(width, height) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Причины, почему настоящей карты нет, — те же слова, что у подложки мини-карты (в словаре они уже есть). */
export const MAP_REASONS = Object.freeze({
  browser: "игра доступна только в приложении",
  missing: "плитки карты не найдены",
  failed: "плитки карты не прочитались",
});

/**
 * Читает карту игры и вырезает рамку.
 *
 * @param {{west:number,east:number,north:number,south:number}} rect рамка мира, метров
 * @param {object} [deps]
 * @returns {Promise<{source:"game", canvas:object, rect:object}|{source:"fallback", reason:string}>}
 */
export async function loadCaptZonesMap(
  rect,
  { available, loadGameTiles, release, cut = cutMap } = {},
) {
  let tiles = null;
  let free = release;
  try {
    const hasBridge =
      available || (await import("../../../api.js")).hasDesktopBridge;
    /* В браузере игры под рукой нет по определению: список установок ушёл бы в сеть за тем, чего там не бывает. */
    if (!hasBridge())
      return { source: "fallback", reason: MAP_REASONS.browser };
    if (!loadGameTiles) {
      const game =
        await import("../../../components/desktop/workshop/world-map-game.js");
      loadGameTiles = () => game.loadWorldMapGameTiles({ chooseGame: false });
      free ||= game.releaseWorldMapGameTiles;
    }
    tiles = await loadGameTiles();
    if (!tiles?.tiles?.length)
      return { source: "fallback", reason: MAP_REASONS.missing };
    const cutOut = await cut(tiles, rect);
    return cutOut
      ? { source: "game", ...cutOut }
      : { source: "fallback", reason: MAP_REASONS.failed };
  } catch {
    return { source: "fallback", reason: MAP_REASONS.failed };
  } finally {
    /* Ссылки на плитки нужны только до выреза: дальше живёт одна картинка. */
    if (tiles && free) free(tiles);
  }
}
