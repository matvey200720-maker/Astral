/*
 * Внутренняя вода векторной большой карты (STRUGGLE REDUX v1, 14.12.2026).
 *
 * Подложка вектора (`MAP_UNDERLAY_MAX_HEIGHT`, слой ниже суши) — это и серая полка моря вокруг острова, и заливка озёр и рек: Аламо-Си, река Занкудо. Полку
 * владелец велел убрать у всех карт (27.10.2026), и обложка рисовала остров без подложки вовсе — на месте Аламо-Си выходила дыра: на тёмной карточке пятно
 * фона, в просмотрщике белое. Растровая карта внутренние озёра оставляет (`map-rim.js`); здесь то же для вектора.
 *
 * Внешнее море — то, до чего от края кадра можно дойти мимо суши. Узкие протоки (река от Аламо-Си к океану) закрываются: суша раздувается на `close` точек,
 * и заливка от края через проток не проходит. Внешняя область потом раздувается обратно на `close + 1`, чтобы полка у самого берега тоже ушла.
 * Остаётся подложка, которая не суша и не внешнее море, — озёра и реки цветом автора.
 *
 * Раздувание закрывает и бухты между островками и знаками автора у берега, и порт внутри круга разметки: их полка оставалась на обложке светлыми пятнами у берега
 * (NICK V4, Hysteria V2, DOWN, UZI PURPLE V2, 16.12.2026). Озеро от бухты отличает устье (`dropCoast`): Аламо-Си выходит к морю 4 точками при 11 675, бухта — 94 при 1447.
 *
 * Вход — RGBA двух снимков одной рамки: суша без подложки (`land`) и только подложка (`under`). Ответ: `{ mask, kept }`, `mask[i] = 1` — точка внутренней воды.
 */

const SOLID = 128;

// Раздувание по квадрату радиуса `r` (расстояние Чебышёва): два прохода скользящим окном по строкам и столбцам.
function dilate(source, width, height, r) {
  if (r <= 0) return source.slice();
  const rows = new Uint8Array(source.length);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let count = 0;
    for (let x = 0; x < Math.min(r, width); x += 1) count += source[row + x];
    for (let x = 0; x < width; x += 1) {
      if (x + r < width) count += source[row + x + r];
      if (x - r - 1 >= 0) count -= source[row + x - r - 1];
      rows[row + x] = count > 0 ? 1 : 0;
    }
  }
  const out = new Uint8Array(source.length);
  for (let x = 0; x < width; x += 1) {
    let count = 0;
    for (let y = 0; y < Math.min(r, height); y += 1) count += rows[y * width + x];
    for (let y = 0; y < height; y += 1) {
      if (y + r < height) count += rows[(y + r) * width + x];
      if (y - r - 1 >= 0) count -= rows[(y - r - 1) * width + x];
      out[y * width + x] = count > 0 ? 1 : 0;
    }
  }
  return out;
}

// Заливка от края кадра по точкам, где `open[i] = 1`, четырьмя соседями.
function reachFromEdge(open, width, height) {
  const reached = new Uint8Array(open.length);
  const queue = new Int32Array(open.length);
  let head = 0;
  let tail = 0;
  const push = (at) => {
    if (open[at] && !reached[at]) {
      reached[at] = 1;
      queue[tail++] = at;
    }
  };
  for (let x = 0; x < width; x += 1) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    push(y * width);
    push(y * width + width - 1);
  }
  while (head < tail) {
    const at = queue[head++];
    const x = at % width;
    if (x > 0) push(at - 1);
    if (x < width - 1) push(at + 1);
    if (at >= width) push(at - width);
    if (at < open.length - width) push(at + width);
  }
  return reached;
}

/*
 * Убирает из маски куски моря: связный кусок, чьё устье (точки рядом с водой вне маски) широко для его площади — `устье² × MOUTH > площадь`.
 * Кусок без выхода к морю остаётся любой. Ответ — сколько точек снято.
 */
const MOUTH = 4;
function dropCoast(mask, isLand, width) {
  const seen = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  let dropped = 0;
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || seen[start]) continue;
    let tail = 0;
    let mouth = 0;
    queue[tail++] = start;
    seen[start] = 1;
    for (let head = 0; head < tail; head += 1) {
      const at = queue[head];
      const x = at % width;
      let sea = false;
      const look = (next) => {
        if (mask[next]) {
          if (!seen[next]) {
            seen[next] = 1;
            queue[tail++] = next;
          }
        } else if (!isLand[next]) sea = true;
      };
      if (x > 0) look(at - 1);
      if (x < width - 1) look(at + 1);
      if (at >= width) look(at - width);
      if (at < mask.length - width) look(at + width);
      if (sea) mouth += 1;
    }
    if (mouth * mouth * MOUTH <= tail) continue;
    for (let n = 0; n < tail; n += 1) mask[queue[n]] = 0;
    dropped += tail;
  }
  return dropped;
}

export function mapInnerWater(land, under, width, height, { close = 4 } = {}) {
  const size = width * height;
  const isLand = new Uint8Array(size);
  for (let i = 0; i < size; i += 1) isLand[i] = land[i * 4 + 3] >= SOLID ? 1 : 0;
  const closed = dilate(isLand, width, height, close);
  const open = new Uint8Array(size);
  for (let i = 0; i < size; i += 1) open[i] = closed[i] ? 0 : 1;
  const outer = dilate(reachFromEdge(open, width, height), width, height, close + 1);
  const mask = new Uint8Array(size);
  let kept = 0;
  for (let i = 0; i < size; i += 1) {
    if (under[i * 4 + 3] >= SOLID && !isLand[i] && !outer[i]) {
      mask[i] = 1;
      kept += 1;
    }
  }
  return { mask, kept: kept - dropCoast(mask, isLand, width) };
}
