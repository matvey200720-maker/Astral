import { IDENTITY, TAG, displayList, multiply, readShape, readSprite } from "@modovik/gfx";

/*
 * Какой кадр прицела поменял автор (04.12.2026, NICK REDUX V4). На обложке части «прицел» стояла точка, кадр SIMPLE_RETICLE
 * (ff328b710f, по ролику competitive v2). Но у NICK, andy, brutal, romarito и sakura этот кадр штатный, автор его не трогал.
 * Работа NICK, кольцо с точкой из его ролика, лежит в кадре WEAPON_PISTOL. Поэтому обложка берёт кадр, который автор поменял.
 *
 * Сток в поставке не лежит (файлы Rockstar в git не кладём). Здесь только отпечатки штатных кадров: хеш геометрии кадра, без байтов тегов,
 * чтобы пересохранение файла другим редактором не делало кадр «изменённым». В хеш идут точки контуров в твипах после матриц размещения,
 * цвета заливок и линий, окраска размещений. Источник — штатный hud_reticle.gfx GTA V Legacy
 * (update.rpf → x64/data/cdimages/scaleform_generic.rpf), снят с чистой копии игры 04.12.2026.
 */

/** Кадры прицела ручного оружия — то, что игрок видит пешком. Порядок решает ничью. */
export const HAND_FRAMES = Object.freeze(["WEAPON_PISTOL", "WEAPONTYPE_SMG", "WEAPONTYPE_RIFLE", "WEAPONTYPE_SHOTGUN", "SIMPLE_RETICLE"]);

/** Отпечатки штатных кадров (`framePrint`). */
export const STOCK_FRAME_PRINTS = Object.freeze({
  WEAPON_PISTOL: "1219ba3ed83700d6",
  WEAPONTYPE_SMG: "fc7d58ca83daceb1",
  WEAPONTYPE_RIFLE: "6acfe7a1fb69c717",
  WEAPONTYPE_SHOTGUN: "67ac4c5779d06845",
  SIMPLE_RETICLE: "fb1e6f22f3931c11",
});

const NEST_DEPTH = 12;
const hex = (value) => (value >>> 0).toString(16).padStart(8, "0");

// Два 32-битных хеша по строке: в браузере и в Node одинаково, без crypto.
function hashText(text) {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
  }
  return hex(a) + hex(b);
}

const point = (m, x, y) => `${Math.round(m.a * x + m.c * y + m.tx)}:${Math.round(m.b * x + m.d * y + m.ty)}`;
const fillWord = (fill) => (fill ? (fill.type === "solid" ? `s${fill.color.join(",")}` : fill.type) : "-");
const tintWord = (cx) => (cx ? `${(cx.mult || []).map((v) => v.toFixed(3)).join(",")}+${(cx.add || []).join(",")}` : "");

function edgeWord(shape, edge, m) {
  const ends = [point(m, edge.x0, edge.y0), ...(edge.cx != null ? [point(m, edge.cx, edge.cy)] : []), point(m, edge.x1, edge.y1)];
  const line = edge.line >= 0 ? shape.lines[edge.line] : null;
  const lineWord = line ? `${line.width}:${(line.color || []).join(",")}` : "-";
  return `${ends.join(" ")}|${fillWord(shape.fills[edge.fill0])}|${fillWord(shape.fills[edge.fill1])}|${lineWord}`;
}

// Строки фигур кадра по глубине: вложенные спрайты — их первый кадр, как рисует игра на паузе.
function shapeWords(gfx, spriteId, frame, matrix, tint, depth, out) {
  for (const placed of displayList(gfx, spriteId, frame)) {
    if (placed.visible === false || placed.clipDepth != null) continue;
    const definition = gfx.definitions.get(placed.characterId);
    if (!definition) continue;
    const at = multiply(matrix, placed.matrix ?? IDENTITY);
    const tinted = tint + tintWord(placed.cxform);
    if (definition.code === TAG.DEFINE_SPRITE) {
      if (depth + 1 < NEST_DEPTH) shapeWords(gfx, placed.characterId, 0, at, tinted, depth + 1, out);
      continue;
    }
    let shape;
    try {
      shape = readShape(gfx.bytes, definition);
    } catch {
      out.push(`?${definition.code}`);
      continue;
    }
    out.push(`${tinted}#${shape.edges.map((edge) => edgeWord(shape, edge, at)).sort().join(";")}`);
  }
}

/** Отпечаток кадра `label` спрайта прицела: 16 знаков hex. */
export function framePrint(gfx, spriteId, label) {
  const words = [];
  shapeWords(gfx, spriteId, label, IDENTITY, "", 0, words);
  return hashText(words.join("\n"));
}

/**
 * Кадр ручного оружия, который поменял автор, или null (все штатные либо их нет в файле).
 * Изменённые кадры группируются по одинаковому виду: берётся вид, который автор поставил на больше всего кадров
 * (competitive v2: точка на SMG, винтовках и дробовиках). При ничьей решает порядок `HAND_FRAMES` (NICK: пистолет).
 * `stock` — отпечатки для сверки (тесты подставляют свои).
 */
export function authorHandFrame(gfx, spriteId, { stock = STOCK_FRAME_PRINTS } = {}) {
  const { labels } = readSprite(gfx, spriteId);
  const groups = new Map();
  for (const label of HAND_FRAMES) {
    if (!labels.has(label)) continue;
    const print = framePrint(gfx, spriteId, label);
    if (print === stock[label]) continue;
    groups.set(print, [...(groups.get(print) ?? []), label]);
  }
  let best = null;
  for (const members of groups.values()) if (!best || members.length > best.length) best = members;
  return best ? best[0] : null;
}
