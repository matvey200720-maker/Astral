/*
 * Картинка без вещей: пустой щит того же фона (14.12.2026).
 *
 * Что на входе: верхний уровень текстуры — стена лотка с висящими куртками и майками, полки со
 * сложенными вещами. Что на выходе: та же стена без них. Фон оценивается крупным медианным
 * окном по уменьшенной картинке: вещь занимает меньше половины окна, поэтому медиана берёт цвет
 * стены вокруг неё; у двух разных стен на одной текстуре (кирпич и светлая плитка) каждая
 * остаётся своей, потому что окно крупное, но не во всю картинку. Результат растягивается обратно
 * плавным (билинейным) переходом — вещи не оставляют ни силуэтов, ни швов.
 *
 * Вырезные картинки (стойки с одеждой на прозрачном фоне, мячи, карты): вещи здесь —
 * непрозрачные силуэты внутри больших прозрачных прямоугольников. Сетка клеток отмечает те, где
 * прозрачного много, отметки замыкаются (силуэт внутри прямоугольника тоже отмечен), и отмеченное
 * становится прозрачным целиком: щит-вырезка пустой. Плотные непрозрачные щиты (стена с куртками)
 * остаются непрозрачными, их цвет — фон без вещей.
 */

const COARSE_SIDE = 96;
/** Сетка клеток для поиска прозрачных щитов: клетка — 1/64 картинки. */
const GRID = 64;
/** Доля прозрачных пикселей, с которой клетка считается частью прозрачного щита. */
const SEE_THROUGH = 0.04;
/** Самый большой силуэт в клетках сетки: связный непрозрачный кусок, примыкающий к прозрачному щиту. */
const SILHOUETTE_CELLS = 400;
/** Сколько раз повторять замыкание и поиск силуэтов, пока отметки растут. */
const MAX_PASSES = 12;
/** Радиус замыкания отметок в клетках. */
const CLOSE_RADIUS = 3;
/** Радиус окна медианы в клетках уменьшенной картинки. */
const WINDOW_RADIUS = 9;

const CHANNELS = 4;

function reduce(rgba, width, height, factorX, factorY) {
  const outWidth = Math.max(1, Math.floor(width / factorX));
  const outHeight = Math.max(1, Math.floor(height / factorY));
  const out = new Float32Array(outWidth * outHeight * CHANNELS);
  for (let y = 0; y < outHeight; y += 1) {
    for (let x = 0; x < outWidth; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;
      const yEnd = Math.min(height, Math.round((y + 1) * factorY));
      const xEnd = Math.min(width, Math.round((x + 1) * factorX));
      for (let sy = Math.round(y * factorY); sy < yEnd; sy += 1) {
        for (let sx = Math.round(x * factorX); sx < xEnd; sx += 1) {
          const at = (sy * width + sx) * 4;
          r += rgba[at];
          g += rgba[at + 1];
          b += rgba[at + 2];
          a += rgba[at + 3];
          count += 1;
        }
      }
      const to = (y * outWidth + x) * CHANNELS;
      out[to] = r / count;
      out[to + 1] = g / count;
      out[to + 2] = b / count;
      out[to + 3] = a / count;
    }
  }
  return { data: out, width: outWidth, height: outHeight };
}

function median(values, count) {
  const part = values.subarray(0, count);
  part.sort();
  return part[count >> 1];
}

function medianField({ data, width, height }, radius) {
  const out = new Float32Array(data.length);
  const window = new Float32Array((radius * 2 + 1) ** 2);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (let channel = 0; channel < CHANNELS; channel += 1) {
        let count = 0;
        for (let dy = -radius; dy <= radius; dy += 1) {
          const sy = y + dy;
          if (sy < 0 || sy >= height) continue;
          for (let dx = -radius; dx <= radius; dx += 1) {
            const sx = x + dx;
            if (sx < 0 || sx >= width) continue;
            window[count++] = data[(sy * width + sx) * CHANNELS + channel];
          }
        }
        out[(y * width + x) * CHANNELS + channel] = median(window, count);
      }
    }
  }
  return { data: out, width, height };
}

/** Замыкание: тонкие щели между отмеченными клетками (стойка из прутьев, рукава) закрываются. */
function closeGaps(marks) {
  for (const grow of [true, false]) {
    const source = Uint8Array.from(marks);
    for (let gy = 0; gy < GRID; gy += 1) {
      for (let gx = 0; gx < GRID; gx += 1) {
        let hit = grow ? 0 : 1;
        for (let dy = -CLOSE_RADIUS; dy <= CLOSE_RADIUS; dy += 1) {
          for (let dx = -CLOSE_RADIUS; dx <= CLOSE_RADIUS; dx += 1) {
            const sx = gx + dx;
            const sy = gy + dy;
            const outside = sx < 0 || sy < 0 || sx >= GRID || sy >= GRID;
            const value = outside ? (grow ? 0 : 1) : source[sy * GRID + sx];
            if (grow && value) hit = 1;
            if (!grow && !value) hit = 0;
          }
        }
        marks[gy * GRID + gx] = hit;
      }
    }
  }
}

/** Силуэт — связный кусок непрозрачных клеток не больше `SILHOUETTE_CELLS`: он тоже уходит. */
function markSilhouettes(marks) {
  const silhouettes = new Uint8Array(marks.length);
  const seen = new Uint8Array(marks.length);
  const around = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let start = 0; start < marks.length; start += 1) {
    if (marks[start] || seen[start]) continue;
    const piece = [];
    const queue = [start];
    seen[start] = 1;
    let touches = false;
    while (queue.length) {
      const cell = queue.pop();
      piece.push(cell);
      const gx = cell % GRID;
      const gy = (cell - gx) / GRID;
      for (const [dx, dy] of around) {
        const sx = gx + dx;
        const sy = gy + dy;
        if (sx < 0 || sy < 0 || sx >= GRID || sy >= GRID) continue;
        const next = sy * GRID + sx;
        if (marks[next]) touches = true;
        else if (!seen[next]) {
          seen[next] = 1;
          queue.push(next);
        }
      }
    }
    if (touches && piece.length <= SILHOUETTE_CELLS)
      for (const cell of piece) silhouettes[cell] = 1;
  }
  for (let cell = 0; cell < marks.length; cell += 1)
    if (silhouettes[cell]) marks[cell] = 1;
}

/** Клетки, где прозрачного много, с замыканием: `Uint8Array(GRID * GRID)`, 1 — прозрачный щит. */
function seeThroughCells(rgba, width, height) {
  const cellW = width / GRID;
  const cellH = height / GRID;
  const marks = new Uint8Array(GRID * GRID);
  for (let gy = 0; gy < GRID; gy += 1) {
    for (let gx = 0; gx < GRID; gx += 1) {
      let clear = 0;
      let total = 0;
      const yEnd = Math.min(height, Math.round((gy + 1) * cellH));
      const xEnd = Math.min(width, Math.round((gx + 1) * cellW));
      for (let y = Math.round(gy * cellH); y < yEnd; y += 1) {
        for (let x = Math.round(gx * cellW); x < xEnd; x += 1) {
          total += 1;
          if (rgba[(y * width + x) * 4 + 3] < 128) clear += 1;
        }
      }
      if (total && clear / total >= SEE_THROUGH) marks[gy * GRID + gx] = 1;
    }
  }
  /* Замыкание и силуэты повторяются, пока отметки не перестанут расти: тогда повторная
     правка уже пустой текстуры находит те же клетки и ничего не меняет. */
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const before = Uint8Array.from(marks);
    closeGaps(marks);
    markSilhouettes(marks);
    if (marks.every((value, cell) => value === before[cell])) break;
  }
  return marks;
}

/** Лёгкое размытие поля 3×3 (дважды): ступеньки медианы не видны на растянутой картинке. */
function smooth({ data, width, height }) {
  let from = data;
  for (let pass = 0; pass < 2; pass += 1) {
    const to = new Float32Array(from.length);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        for (let channel = 0; channel < CHANNELS; channel += 1) {
          let sum = 0;
          let count = 0;
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              const sx = x + dx;
              const sy = y + dy;
              if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
              sum += from[(sy * width + sx) * CHANNELS + channel];
              count += 1;
            }
          }
          to[(y * width + x) * CHANNELS + channel] = sum / count;
        }
      }
    }
    from = to;
  }
  return { data: from, width, height };
}

/** Значение поля в точке (в долях картинки), билинейно. */
function sample({ data, width, height }, u, v, channel) {
  const x = Math.min(width - 1, Math.max(0, u * width - 0.5));
  const y = Math.min(height - 1, Math.max(0, v * height - 0.5));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const at = (px, py) => data[(py * width + px) * CHANNELS + channel];
  return (
    at(x0, y0) * (1 - fx) * (1 - fy) +
    at(x1, y0) * fx * (1 - fy) +
    at(x0, y1) * (1 - fx) * fy +
    at(x1, y1) * fx * fy
  );
}

/**
 * Тон пустого щита: серо-бежевое светлое дерево, как доски стены лотка. Тёмный фон картинки (кирпич,
 * чёрные плиты за вещами) поднимается к этому тону до яркости не ниже `PLATE_FLOOR`; всё, что
 * светлее, остаётся как есть. Подъём ровно до порога, поэтому повторная правка уже пустого щита
 * ничего не меняет.
 */
const PLATE_TONE = [176, 158, 128];
const PLATE_FLOOR = 150;
const lumaOf = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const PLATE_LUMA = lumaOf(...PLATE_TONE);

function plateTone(r, g, b) {
  const luma = lumaOf(r, g, b);
  if (luma >= PLATE_FLOOR) return [r, g, b];
  const mix = (PLATE_FLOOR - luma) / (PLATE_LUMA - luma);
  return [
    r + (PLATE_TONE[0] - r) * mix,
    g + (PLATE_TONE[1] - g) * mix,
    b + (PLATE_TONE[2] - b) * mix,
  ];
}

/**
 * Пустой щит: `rgba` (width × height) → такая же картинка, где цвет каждого пикселя — цвет
 * стены вокруг него, а тёмное поднято до тона светлого дерева (`plateTone`). Возвращает новый
 * `Uint8ClampedArray`, вход не меняется; прозрачные щиты становятся прозрачными целиком.
 */
export function emptyBoard(rgba, width, height) {
  const longest = Math.max(width, height);
  const factor = Math.max(1, longest / COARSE_SIDE);
  const small = reduce(rgba, width, height, factor, factor);
  const wall = smooth(
    medianField(
      small,
      Math.min(
        WINDOW_RADIUS,
        Math.max(1, Math.floor(Math.min(small.width, small.height) / 3)),
      ),
    ),
  );
  const clear = seeThroughCells(rgba, width, height);
  const out = new Uint8ClampedArray(rgba.length);
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      const at = (y * width + x) * 4;
      const [r, g, b] = plateTone(
        sample(wall, u, v, 0),
        sample(wall, u, v, 1),
        sample(wall, u, v, 2),
      );
      out[at] = r;
      out[at + 1] = g;
      out[at + 2] = b;
      const cell =
        Math.min(GRID - 1, Math.floor(u * GRID)) +
        Math.min(GRID - 1, Math.floor(v * GRID)) * GRID;
      out[at + 3] = clear[cell] ? 0 : rgba[at + 3];
    }
  }
  return out;
}

/** Светлее этого — тень (на теневой карте магазина светлое — «тень есть», тёмное — «нет»). */
const SHADOW_LEVEL = 96;
/** Самое большое пятно, которое считается тенью вещи: пикселей и сторона коробки. */
const BLOB_AREA = 1400;
const BLOB_SIDE = 44;
/** Вокруг тени вещи — тёмное поле: средняя яркость кольца вокруг пятна не выше, светлого в нём не больше доли. */
const RING_DARK = 90;
const RING_LIGHT_SHARE = 0.1;

/** Пиксель считается изменённым, если канал сдвинулся больше, чем на столько. */
const CHANGED_STEP = 48;
/** Доля изменённых пикселей, ниже которой картинка уже чистая (сжатие оставляет редкие точки). */
const CHANGED_SHARE = 0.0005;

/**
 * Размытый край пятна: тень вещи — светлое ядро и мягкий ореол вокруг. Поле под пятном — медиана значений
 * кольца на расстоянии `HALO` от пятна (поле, а не ореол), а ореол — всё, что ярче поля больше чем на
 * `HALO_MARGIN` и лежит не дальше `HALO` шагов от ядра.
 */
const HALO = 12;
const HALO_MARGIN = 6;
const FEATHER = 4;

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function brightness(rgba, at) {
  return Math.max(rgba[at * 4], rgba[at * 4 + 1], rgba[at * 4 + 2]);
}

/**
 * Запечённая тень без пятен от вещей (магазины, слой «Удаление объектов»). На теневой карте
 * тени висящих курток, полок и стоек — небольшие светлые пятна внутри тёмных полей; тень пола,
 * потолка и стен целиком — большие светлые области, ряды тонких полос — длинные. Пятно
 * найдено, если это связный светлый кусок меньше `BLOB_AREA` пикселей и `BLOB_SIDE` по стороне,
 * окружённый тёмным полем: его пиксели (и ещё два вокруг, на размытый край) закрашиваются цветом
 * поля. Всё остальное, включая швы и края больших теней, остаётся байт в байт.
 */
export function clearShadowBlobs(rgba, width, height) {
  /* Размеры заданы для карты 512 пикселей; у карты крупнее те же вещи занимают больше пикселей. */
  const scale = Math.max(1, Math.max(width, height) / 512);
  const blobArea = BLOB_AREA * scale * scale;
  const blobSide = BLOB_SIDE * scale;
  const halo = Math.round(HALO * scale);
  const out = new Uint8ClampedArray(rgba);
  const total = width * height;
  const label = new Int32Array(total);
  let next = 0;
  const stack = new Int32Array(total);
  for (let start = 0; start < total; start += 1) {
    if (label[start] || brightness(rgba, start) < SHADOW_LEVEL) continue;
    next += 1;
    const piece = [];
    let top = 0;
    stack[top++] = start;
    label[start] = next;
    let x0 = width;
    let y0 = height;
    let x1 = 0;
    let y1 = 0;
    while (top) {
      const at = stack[--top];
      piece.push(at);
      const x = at % width;
      const y = (at - x) / width;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (piece.length > BLOB_AREA) {
        /* слишком большое — просто дочитываем связность, чтобы не пересчитывать */
      }
      for (const [dx, dy] of NEIGHBOURS) {
        const sx = x + dx;
        const sy = y + dy;
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
        const to = sy * width + sx;
        if (label[to] || brightness(rgba, to) < SHADOW_LEVEL) continue;
        label[to] = next;
        stack[top++] = to;
      }
    }
    if (
      piece.length > blobArea ||
      x1 - x0 + 1 > blobSide ||
      y1 - y0 + 1 > blobSide
    )
      continue;
    /* кольцо: пиксели в трёх шагах от пятна, не вошедшие в него */
    const ring = [];
    const seen = new Set(piece);
    const near = new Set();
    for (const at of piece) {
      const x = at % width;
      const y = (at - x) / width;
      for (let dy = -3; dy <= 3; dy += 1)
        for (let dx = -3; dx <= 3; dx += 1) {
          const sx = x + dx;
          const sy = y + dy;
          if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
          const to = sy * width + sx;
          if (!seen.has(to) && !near.has(to)) {
            near.add(to);
            ring.push(to);
          }
        }
    }
    if (!ring.length) continue;
    const levels = ring.map((at) => brightness(rgba, at));
    const mean = levels.reduce((a, b) => a + b, 0) / levels.length;
    const light = levels.filter((value) => value >= 160).length / levels.length;
    if (mean > RING_DARK || light > RING_LIGHT_SHARE) continue;
    /* цвет поля — нижняя четверть дальнего кольца (там поле, а не ореол пятна и не соседние пятна), но не ярче
       середины ближнего кольца: вокруг светлого куска карты пятно не должно становиться светлее своего места */
    const far = [];
    for (
      let y = Math.max(0, y0 - halo - 3);
      y <= Math.min(height - 1, y1 + halo + 3);
      y += 1
    )
      for (
        let x = Math.max(0, x0 - halo - 3);
        x <= Math.min(width - 1, x1 + halo + 3);
        x += 1
      ) {
        const distance = Math.max(x0 - x, x - x1, y0 - y, y - y1, 0);
        if (distance >= halo - 2 && distance <= halo + 3)
          far.push(y * width + x);
      }
    const fill = [0, 1, 2].map((channel) => {
      const quantile = (list, share) => {
        const values = list
          .map((at) => rgba[at * 4 + channel])
          .sort((a, b) => a - b);
        return values[Math.floor((values.length - 1) * share)];
      };
      return Math.min(
        quantile(far.length ? far : ring, 0.25),
        quantile(ring, 0.5),
      );
    });
    const baseline = Math.max(...fill);
    const painted = new Set(piece);
    /* ореол: от ядра наружу, пока пиксель заметно ярче поля; чужие светлые куски не задеваем */
    let edge = piece;
    for (let step = 0; step < halo && edge.length; step += 1) {
      const grown = [];
      for (const at of edge) {
        const x = at % width;
        const y = (at - x) / width;
        for (const [dx, dy] of NEIGHBOURS) {
          const sx = x + dx;
          const sy = y + dy;
          if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
          const to = sy * width + sx;
          if (painted.has(to) || (label[to] && label[to] !== next)) continue;
          if (brightness(rgba, to) <= baseline + HALO_MARGIN) continue;
          painted.add(to);
          grown.push(to);
        }
      }
      edge = grown;
    }
    for (const at of piece) {
      const x = at % width;
      const y = (at - x) / width;
      for (let dy = -2; dy <= 2; dy += 1)
        for (let dx = -2; dx <= 2; dx += 1) {
          const sx = x + dx;
          const sy = y + dy;
          if (sx >= 0 && sy >= 0 && sx < width && sy < height)
            painted.add(sy * width + sx);
        }
    }
    for (const at of painted)
      for (const channel of [0, 1, 2]) out[at * 4 + channel] = fill[channel];
    /* край без ступеньки: несколько шагов наружу светлее поля подтягиваются к нему всё слабее */
    let rim = painted;
    for (let step = 1; step <= FEATHER; step += 1) {
      const weight = 1 - step / (FEATHER + 1);
      const grown = new Set();
      for (const at of rim) {
        const x = at % width;
        const y = (at - x) / width;
        for (const [dx, dy] of NEIGHBOURS) {
          const sx = x + dx;
          const sy = y + dy;
          if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
          const to = sy * width + sx;
          if (painted.has(to) || grown.has(to)) continue;
          grown.add(to);
          for (const channel of [0, 1, 2]) {
            const index = to * 4 + channel;
            if (out[index] > fill[channel])
              out[index] = Math.round(
                fill[channel] * weight + out[index] * (1 - weight),
              );
          }
        }
      }
      rim = grown;
    }
  }
  return out;
}

/**
 * Карточки теней вещей на стенах (14.12.2026, слово владельца: убирается всё, что продаётся). У Binco
 * слэтвол и стена с ярлыками получают тень от курток прямо из теневой карты: на ней отдельные
 * карточки-прямоугольники, внутри которых куртки, джинсы и полки дают крупные размытые пятна. Они
 * срастаются с краем карточки или больше `BLOB_AREA`, поэтому `clearShadowBlobs` их не берёт.
 * Прямоугольник `cards` задан долями картинки `[x0, y0, x1, y1]` (работает и у «+hi»): всё, что в нём
 * светлее поля, становится полем — нижней двадцатой долей яркости внутри прямоугольника. Края карточек
 * (светлая рамка) лежат вне прямоугольника и остаются.
 */
export function clearShadowCards(rgba, width, height, cards) {
  const out = new Uint8ClampedArray(rgba);
  for (const [fx0, fy0, fx1, fy1] of cards || []) {
    const x0 = Math.max(0, Math.round(fx0 * width));
    const y0 = Math.max(0, Math.round(fy0 * height));
    const x1 = Math.min(width, Math.round(fx1 * width));
    const y1 = Math.min(height, Math.round(fy1 * height));
    if (x1 <= x0 || y1 <= y0) continue;
    const levels = [];
    for (let y = y0; y < y1; y += 1)
      for (let x = x0; x < x1; x += 1)
        levels.push(brightness(rgba, y * width + x));
    levels.sort((a, b) => a - b);
    const field = levels[Math.floor((levels.length - 1) * 0.05)];
    for (let y = y0; y < y1; y += 1)
      for (let x = x0; x < x1; x += 1) {
        const at = y * width + x;
        const peak = brightness(rgba, at);
        if (peak <= field) continue;
        /* цвет пикселя сохраняет оттенок, яркость опускается до поля */
        const scale = field / peak;
        for (const channel of [0, 1, 2])
          out[at * 4 + channel] = Math.round(rgba[at * 4 + channel] * scale);
      }
  }
  return out;
}

/** Теневая карта уже без пятен: правка не изменила бы заметного числа пикселей. */
export function sameShadows(before, after) {
  let changed = 0;
  for (let at = 0; at < before.length; at += 4)
    if (
      Math.abs(before[at] - after[at]) > CHANGED_STEP ||
      Math.abs(before[at + 1] - after[at + 1]) > CHANGED_STEP ||
      Math.abs(before[at + 2] - after[at + 2]) > CHANGED_STEP
    )
      changed += 1;
  return changed / (before.length / 4) <= CHANGED_SHARE;
}
