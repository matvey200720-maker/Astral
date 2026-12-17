// Рисовальщик сцены `GfxMovie` на холст 2D: фигуры путями (заливки по стилям, градиенты, растры), маски ClipDepth и setMask
// слоями, цветовые преобразования, рисование из скрипта и текстовые поля. Холсты слоёв даёт `createLayer(w, h)`.
import { TAG } from "../file.js";
import { readBitmap } from "../bitmap.js";
import { Clip, Leaf, TextNode, combineCx, multiply, FLAT } from "./stage.js";

const GRADIENT_FIELD = 16384;
const TIMELINE_DEPTH = -16384;
const BLENDS = { 3: "multiply", 4: "screen", 5: "lighten", 6: "darken", 7: "difference", 8: "lighter", 12: "destination-out", 13: "overlay", 14: "hard-light" };

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

function tint(color, cx) {
  const r = clamp255(color[0] * cx.mult[0] + cx.add[0]);
  const g = clamp255(color[1] * cx.mult[1] + cx.add[1]);
  const b = clamp255(color[2] * cx.mult[2] + cx.add[2]);
  const a = clamp255((color[3] ?? 255) * cx.mult[3] + cx.add[3]);
  return [r, g, b, a];
}

const css = ([r, g, b, a]) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${(a / 255).toFixed(4)})`;
const plainRgb = (cx) => cx.mult[0] === 1 && cx.mult[1] === 1 && cx.mult[2] === 1 && !cx.add[0] && !cx.add[1] && !cx.add[2] && !cx.add[3];
const cxKey = (cx) => `${cx.mult.join(",")}|${cx.add.join(",")}`;

/**
 * Правило заливки Scaleform — чёт-нечет, как у растра без холста (`raster.js`): вложенный контур вырезает дырку, в какую бы сторону ни шёл. С правилом холста по
 * умолчанию логотип автора «812» (tresk, мини-карта) выходил чёрной кляксой: обводка с вырезами под буквы заливалась сплошь (16.12.2026).
 */
const FILL_RULE = "evenodd";

/** Контуры одной заливки: рёбра с этим стилем слева или справа, сцепленные в замкнутые пути. */
function fillContours(edges, index) {
  const pieces = [];
  for (const edge of edges) {
    if (edge.fill0 === edge.fill1) continue;
    if (edge.fill1 === index) pieces.push(edge);
    else if (edge.fill0 === index) pieces.push(reverse(edge));
  }
  const starts = new Map();
  for (const piece of pieces) {
    const key = `${piece.x0},${piece.y0}`;
    if (!starts.has(key)) starts.set(key, []);
    starts.get(key).push(piece);
  }
  const used = new Set();
  const contours = [];
  for (const first of pieces) {
    if (used.has(first)) continue;
    const contour = [];
    let at = first;
    while (at && !used.has(at)) {
      used.add(at);
      contour.push(at);
      const next = starts.get(`${at.x1},${at.y1}`)?.find((candidate) => !used.has(candidate));
      at = next;
    }
    contours.push(contour);
  }
  return contours;
}

function reverse(edge) {
  return { x0: edge.x1, y0: edge.y1, x1: edge.x0, y1: edge.y0, cx: edge.cx, cy: edge.cy };
}

function contoursPath(contours, PathCtor) {
  const path = new PathCtor();
  for (const contour of contours) {
    if (!contour.length) continue;
    path.moveTo(contour[0].x0, contour[0].y0);
    for (const edge of contour) {
      if (edge.cx === undefined) path.lineTo(edge.x1, edge.y1);
      else path.quadraticCurveTo(edge.cx, edge.cy, edge.x1, edge.y1);
    }
    path.closePath();
  }
  return path;
}

function linePaths(edges, index, PathCtor) {
  const path = new PathCtor();
  let tail = null;
  for (const edge of edges) {
    if (edge.line !== index) {
      tail = null;
      continue;
    }
    if (!(tail && tail.x1 === edge.x0 && tail.y1 === edge.y0 && tail.run === edge.run)) path.moveTo(edge.x0, edge.y0);
    if (edge.cx === undefined) path.lineTo(edge.x1, edge.y1);
    else path.quadraticCurveTo(edge.cx, edge.cy, edge.x1, edge.y1);
    tail = edge;
  }
  return path;
}

/**
 * Рисовальщик. `createLayer(w, h)` → холст (OffscreenCanvas или <canvas>); `Path2D` — конструктор путей (в окне — глобальный);
 * `images(id, external)` → готовый источник картинки для растра фильма или внешней текстуры (`null` — нет картинки).
 */
export function createCanvasPainter({ createLayer, Path2D: PathCtor = globalThis.Path2D, images = null } = {}) {
  const shapePaths = new Map();
  const tinted = new Map();
  const layers = [];
  const notes = new Set();
  let movieRef = null;

  const note = (text) => {
    if (notes.size < 100) notes.add(text);
  };

  function pathsOf(movie, id) {
    if (!shapePaths.has(id)) {
      const shape = movie.shapeOf(id);
      shapePaths.set(
        id,
        shape
          ? {
              shape,
              fills: shape.fills.map((_, index) => contoursPath(fillContours(shape.edges, index), PathCtor)),
              lines: shape.lines.map((_, index) => linePaths(shape.edges, index, PathCtor)),
            }
          : null,
      );
    }
    return shapePaths.get(id);
  }

  function acquire(width, height) {
    const free = layers.find((layer) => !layer.busy && layer.canvas.width === width && layer.canvas.height === height);
    const layer = free ?? { canvas: createLayer(width, height), busy: false };
    if (!free) {
      layer.ctx = layer.canvas.getContext("2d");
      layers.push(layer);
    }
    layer.busy = true;
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    layer.ctx.globalAlpha = 1;
    layer.ctx.globalCompositeOperation = "source-over";
    layer.ctx.clearRect(0, 0, width, height);
    return layer;
  }

  const release = (layer) => {
    layer.busy = false;
  };

  /** Источник картинки символа с учётом цвета (кэш по цвету). */
  function imageOf(movie, id) {
    return images?.(id, movie.gfx.externalImages.get(id) ?? null) ?? null;
  }

  function tintedImage(source, id, cx) {
    if (plainRgb(cx)) return source;
    const key = `${id}|${cxKey({ mult: [...cx.mult.slice(0, 3), 1], add: [...cx.add.slice(0, 3), 0] })}`;
    if (tinted.has(key)) return tinted.get(key);
    const width = source.width;
    const height = source.height;
    const layer = createLayer(width, height);
    const ctx = layer.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, width, height);
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      px[i] = clamp255(px[i] * cx.mult[0] + cx.add[0]);
      px[i + 1] = clamp255(px[i + 1] * cx.mult[1] + cx.add[1]);
      px[i + 2] = clamp255(px[i + 2] * cx.mult[2] + cx.add[2]);
    }
    ctx.putImageData(data, 0, 0);
    if (tinted.size > 64) tinted.delete(tinted.keys().next().value);
    tinted.set(key, layer);
    return layer;
  }

  function setMatrix(ctx, m) {
    ctx.setTransform(m.a, m.b, m.c, m.d, m.tx, m.ty);
  }

  function gradient(ctx, style, cx) {
    const g =
      style.type === "linear"
        ? ctx.createLinearGradient(-GRADIENT_FIELD, 0, GRADIENT_FIELD, 0)
        : ctx.createRadialGradient((style.focal || 0) * GRADIENT_FIELD, 0, 0, 0, 0, GRADIENT_FIELD);
    for (const stop of style.stops) g.addColorStop(Math.min(1, Math.max(0, stop.ratio)), css(tint(stop.color, cx)));
    return g;
  }

  function fillWith(ctx, movie, path, style, m, cx, view) {
    if (view.maskMode) {
      ctx.fillStyle = "#fff";
      ctx.fill(path, FILL_RULE);
      return;
    }
    switch (style.type) {
      case "solid": {
        const color = tint(style.color, cx);
        if (color[3] <= 0) return;
        ctx.fillStyle = css(color);
        ctx.fill(path, FILL_RULE);
        return;
      }
      case "linear":
      case "radial": {
        ctx.save();
        ctx.clip(path, FILL_RULE);
        const sm = style.matrix;
        ctx.transform(sm.a, sm.b, sm.c, sm.d, sm.tx, sm.ty);
        ctx.fillStyle = gradient(ctx, style, cx);
        ctx.fillRect(-GRADIENT_FIELD * 64, -GRADIENT_FIELD * 64, GRADIENT_FIELD * 128, GRADIENT_FIELD * 128);
        ctx.restore();
        return;
      }
      case "bitmap": {
        const source = imageOf(movie, style.bitmapId);
        if (!source) {
          note(`картинка ${movie.exportNames.get(style.bitmapId) || movie.gfx.externalImages.get(style.bitmapId)?.exportName || style.bitmapId} не загружена`);
          return;
        }
        const external = movie.gfx.externalImages.get(style.bitmapId);
        const width = external?.width || source.width;
        const height = external?.height || source.height;
        const picture = tintedImage(source, style.bitmapId, cx);
        ctx.save();
        ctx.clip(path, FILL_RULE);
        const sm = style.matrix;
        ctx.transform(sm.a, sm.b, sm.c, sm.d, sm.tx, sm.ty);
        ctx.imageSmoothingEnabled = style.smooth !== false;
        ctx.globalAlpha *= Math.max(0, Math.min(1, cx.mult[3] + cx.add[3] / 255));
        if (style.repeat) {
          const pattern = ctx.createPattern(picture, "repeat");
          if (pattern) {
            if (width !== source.width || height !== source.height) ctx.scale(width / source.width, height / source.height);
            ctx.fillStyle = pattern;
            ctx.fillRect(-1e6, -1e6, 2e6, 2e6);
          }
        } else {
          ctx.drawImage(picture, 0, 0, width, height);
        }
        ctx.restore();
        return;
      }
      default:
        return;
    }
  }

  function drawShape(ctx, movie, node, m, cx, view) {
    const paths = pathsOf(movie, node.characterId);
    if (!paths) return;
    if (paths.shape.morph && node.ratio) note("морф нарисован в начальном виде");
    setMatrix(ctx, m);
    paths.shape.fills.forEach((style, index) => fillWith(ctx, movie, paths.fills[index], style, m, cx, view));
    if (view.maskMode) return;
    const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
    paths.shape.lines.forEach((style, index) => {
      const color = style.fill?.type === "solid" ? tint(style.fill.color, cx) : style.color ? tint(style.color, cx) : null;
      if (!color || color[3] <= 0) return;
      ctx.strokeStyle = css(color);
      ctx.lineWidth = Math.max(style.width || 0, 1 / scale);
      ctx.lineCap = style.startCap ?? style.cap ?? "round";
      ctx.lineJoin = style.join ?? "round";
      ctx.stroke(paths.lines[index]);
    });
  }

  function drawImageNode(ctx, movie, node, m, cx, view) {
    const source = imageOf(movie, node.characterId);
    const size = movie.imageSize(node.characterId);
    if (!source || !size) {
      note(`картинка ${node.characterId} не загружена`);
      return;
    }
    setMatrix(ctx, m);
    if (view.maskMode) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size.width * 20, size.height * 20);
      return;
    }
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, cx.mult[3] + cx.add[3] / 255));
    ctx.drawImage(tintedImage(source, node.characterId, cx), 0, 0, size.width * 20, size.height * 20);
    ctx.restore();
  }

  function drawText(ctx, movie, node, m, cx, view) {
    if (!node.text) return;
    const bounds = node.field.bounds;
    setMatrix(ctx, m);
    const size = node.size * 20;
    const colour = node.htmlColor ?? node.textColor;
    const color = tint([(colour >> 16) & 255, (colour >> 8) & 255, colour & 255, 255 * node.textAlpha], cx);
    if (color[3] <= 0 && !view.maskMode) return;
    ctx.fillStyle = view.maskMode ? "#fff" : css(color);
    ctx.font = `${size}px ${view.fontFamily(node.font)}`;
    ctx.textBaseline = "alphabetic";
    const left = bounds.xmin * 20 + 40;
    const right = bounds.xmax * 20 - 40;
    const align = node.align === "right" ? "right" : node.align === "center" ? "center" : "left";
    ctx.textAlign = align;
    const x = align === "right" ? right : align === "center" ? (left + right) / 2 : left;
    const lines = node.text.split(/\r\n|\r|\n/);
    lines.forEach((line, i) => ctx.fillText(line, x, bounds.ymin * 20 + 40 + size * (0.9 + i * 1.15)));
    if (!movie.options.fontNames && node.font) note(`шрифт «${node.font}» заменён шрифтом системы`);
  }

  function drawDrawing(ctx, movie, clip, m, cx, view) {
    const commands = clip.drawing?.commands;
    if (!commands?.length) return;
    setMatrix(ctx, m);
    let fill = null;
    let path = null;
    let line = null;
    const flush = () => {
      if (path && fill) {
        if (view.maskMode) {
          ctx.fillStyle = "#fff";
          ctx.fill(path, FILL_RULE);
        } else if (fill.op === "fill") {
          const color = tint([(fill.rgb >> 16) & 255, (fill.rgb >> 8) & 255, fill.rgb & 255, fill.alpha * 255], cx);
          ctx.fillStyle = css(color);
          ctx.fill(path, FILL_RULE);
        } else if (fill.op === "bitmap" && fill.bitmap !== null) {
          fillWith(ctx, movie, path, { type: "bitmap", bitmapId: fill.bitmap, matrix: fill.matrix, repeat: fill.repeat, smooth: fill.smooth }, m, cx, view);
        }
      }
      if (path && line && line.width !== null && !view.maskMode) {
        ctx.strokeStyle = css(tint([(line.rgb >> 16) & 255, (line.rgb >> 8) & 255, line.rgb & 255, line.alpha * 255], cx));
        ctx.lineWidth = Math.max(20, line.width * 20);
        ctx.stroke(path);
      }
    };
    for (const command of commands) {
      switch (command.op) {
        case "fill":
        case "bitmap":
          flush();
          fill = command;
          path = new PathCtor();
          break;
        case "line":
          line = command;
          break;
        case "move":
          if (!path) path = new PathCtor();
          path.moveTo(command.x, command.y);
          break;
        case "lineTo":
          if (!path) path = new PathCtor();
          path.lineTo(command.x, command.y);
          break;
        case "curveTo":
          if (!path) path = new PathCtor();
          path.quadraticCurveTo(command.cx, command.cy, command.x, command.y);
          break;
        case "end":
          flush();
          fill = null;
          path = null;
          break;
        default:
          break;
      }
    }
    flush();
  }

  function drawMasked(ctx, view, content, mask) {
    const { width, height } = ctx.canvas;
    const layer = acquire(width, height);
    const shape = acquire(width, height);
    try {
      content(layer.ctx);
      mask(shape.ctx);
      layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
      layer.ctx.globalAlpha = 1;
      layer.ctx.globalCompositeOperation = "destination-in";
      layer.ctx.drawImage(shape.canvas, 0, 0);
      layer.ctx.globalCompositeOperation = "source-over";
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(layer.canvas, 0, 0);
      ctx.restore();
    } finally {
      release(layer);
      release(shape);
    }
  }

  function drawChildren(ctx, movie, clip, m, cx, view) {
    const list = [...clip.children.values()].filter((child) => !child.removed).sort((a, b) => a.depth - b.depth);
    for (let i = 0; i < list.length; i += 1) {
      const child = list[i];
      if (!child.clipDepth) {
        drawNode(ctx, movie, child, m, cx, view);
        continue;
      }
      const group = [];
      let j = i + 1;
      /* ClipDepth — глубина тега; у детей таймлайна глубина сдвинута на −16384 (как во Flash). */
      const limit = child.clipDepth + TIMELINE_DEPTH;
      while (j < list.length && list[j].depth <= limit) {
        group.push(list[j]);
        j += 1;
      }
      i = j - 1;
      if (view.maskMode) {
        for (const member of group) drawNode(ctx, movie, member, m, cx, view);
        continue;
      }
      if (!group.length) continue;
      drawMasked(
        ctx,
        view,
        (inner) => group.forEach((member) => drawNode(inner, movie, member, m, cx, view)),
        (inner) => drawNode(inner, movie, child, m, FLAT, { ...view, maskMode: true, ignoreVisible: true }),
      );
    }
  }

  function drawNode(ctx, movie, node, parentMatrix, parentCx, view) {
    if (!node.visible && !view.ignoreVisible) return;
    if (node.maskOwner && !view.maskMode) return;
    const m = multiply(parentMatrix, node.matrix);
    const cx = view.maskMode ? FLAT : combineCx(parentCx, node.cxform);
    if (!view.maskMode && cx.mult[3] <= 0 && cx.add[3] <= 0) return;
    const blend = node.blend > 2 && BLENDS[node.blend] ? BLENDS[node.blend] : null;
    const inner = blend && !view.maskMode ? { ...view, blend } : view;
    if (node.mask && !view.maskMode && !node.mask.removed) {
      const maskMatrix = multiply(view.base, movie.worldMatrix(node.mask));
      drawMasked(
        ctx,
        inner,
        (layer) => drawContent(layer, movie, node, m, cx, inner),
        (layer) => drawContent(layer, movie, node.mask, maskMatrix, FLAT, { ...inner, maskMode: true, ignoreVisible: true }),
      );
      return;
    }
    drawContent(ctx, movie, node, m, cx, inner);
  }

  function drawContent(ctx, movie, node, m, cx, view) {
    const previous = ctx.globalCompositeOperation;
    if (view.blend && !view.maskMode) ctx.globalCompositeOperation = view.blend;
    if (node instanceof Leaf) {
      if (node.kind === "shape") drawShape(ctx, movie, node, m, cx, view);
      else if (node.kind === "image") drawImageNode(ctx, movie, node, m, cx, view);
      else note("статический текст в предпросмотре не рисуется");
    } else if (node instanceof TextNode) {
      drawText(ctx, movie, node, m, cx, view);
    } else if (node instanceof Clip) {
      if (node.filters?.length && !view.maskMode) note(`фильтры (${node.filters.join(", ")}) не рисуются`);
      drawDrawing(ctx, movie, node, m, cx, view);
      drawChildren(ctx, movie, node, m, cx, view);
    }
    ctx.globalCompositeOperation = previous;
  }

  return {
    notes,
    /**
     * Кадр фильма на холст: `scale` — пикселей на точку сцены, `origin` — где точка (0, 0) сцены на холсте, `clear` — очистить холст,
     * `fontFamily(name)` — шрифт CSS для шрифта фильма.
     */
    paint(ctx, movie, { scale = 1, origin = { x: 0, y: 0 }, clear = true, fontFamily = () => "sans-serif" } = {}) {
      if (movieRef !== movie) {
        shapePaths.clear();
        tinted.clear();
        movieRef = movie;
      }
      if (clear) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      }
      const base = { a: scale / 20, b: 0, c: 0, d: scale / 20, tx: origin.x, ty: origin.y };
      ctx.save();
      drawNode(ctx, movie, movie.root, base, FLAT, { base, maskMode: false, fontFamily });
      ctx.restore();
    },
  };
}

/** Растры фильма (DefineBitsLossless, JPEG) в RGBA без премультипликации; внешние текстуры — снаружи. */
export function filmBitmapPixels(gfx, id) {
  const tag = gfx.definitions.get(id);
  if (!tag) return null;
  if (tag.code === TAG.DEFINE_BITS_LOSSLESS || tag.code === TAG.DEFINE_BITS_LOSSLESS2) {
    const bitmap = readBitmap(gfx.bytes, tag);
    if (!bitmap) return null;
    if (tag.code === TAG.DEFINE_BITS_LOSSLESS2) {
      const px = bitmap.rgba;
      for (let i = 0; i < px.length; i += 4) {
        const a = px[i + 3];
        if (a > 0 && a < 255) {
          px[i] = Math.min(255, Math.round((px[i] * 255) / a));
          px[i + 1] = Math.min(255, Math.round((px[i + 1] * 255) / a));
          px[i + 2] = Math.min(255, Math.round((px[i + 2] * 255) / a));
        }
      }
    }
    return bitmap;
  }
  return null;
}
