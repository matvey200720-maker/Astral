/*
 * Своя картинка вместо луны (27.11.2026, слово владельца: «чтобы в этом круге отображалась картинка»).
 *
 * Лист луны в игре — квадрат `moon-new` (128×128, RGBA): игра ставит его в сторону луны, форму держит его альфа. Здесь человеческая картинка
 * (PNG, JPG, WebP, уже разобранная окном в пиксели) приводится к такому квадрату двумя способами:
 *   - «в круге» (`disc`): картинка закрывает весь круг (по меньшей стороне, лишнее по бокам обрезается) и режется по диску с мягким краем;
 *   - «как есть» (`asis`): картинка целиком вписана в квадрат со своей прозрачностью — PNG любой формы заменяет диск как нарисован.
 * Модуль чистый — без DOM и без файлов: тот же код рисует кадр окна и лист для установки в игру (как `sky-body.js`).
 *
 * Пиксели считаются в линейном свете (усреднение при уменьшении не темнит картинку) и с прозрачностью `premultiplied`: край картинки не
 * получает тёмной каймы от «чёрных» прозрачных пикселей. Выход — sRGB, прямая прозрачность, 8 бит, как у `renderBody`.
 */

/**
 * «Яркость луны» для своей картинки по умолчанию (27.11.2026, приёмка). Игра светит луну числами таймцикла (цвет луны × `sky_moon_iten`: в полночь ≈ 2), и лист с яркими
 * цветами при полной яркости выгорает в белый диск (кадр с тестовой картинкой: от рисунка остаётся розовая стрелка). Поле то же, что у ползунка, — `moon.brightness` слота;
 * умолчание ставится один раз, когда вместо луны выбрали свою картинку, и возвращается, когда её убрали (`look.js: setMoonBody`).
 */
export const OWN_PICTURE_BRIGHTNESS = 0.4;

/**
 * Слоты, на которых «Яркость луны» поставило умолчание картинки само (не человек): номера слотов, уникальные, по возрастанию. Всё, что не целое число в пределах таймцикла (до 13 слотов
 * в игре, запас до 32), отбрасывается; пусто — пустой список.
 */
export function normalizeAutoSlots(raw) {
  if (!Array.isArray(raw)) return [];
  return [
    ...new Set(
      raw.filter(
        (value) => Number.isInteger(value) && value >= 0 && value < 32,
      ),
    ),
  ].sort((a, b) => a - b);
}

/** Способы вписать картинку в лист. */
export const IMAGE_FITS = Object.freeze(["disc", "asis"]);

/** Сторона исходника, который держит проект: больше окно уменьшает до загрузки (запас под лист больше 128 в будущем; в игру сейчас идёт 128). */
export const IMAGE_SOURCE_MAX = 512;
/** Предел файла, который окно готово разбирать, — чтобы случайно выбранное видео или панорама не зависли. */
export const IMAGE_FILE_MAX_BYTES = 12 * 1024 * 1024;

/**
 * Доля половины квадрата, которую занимает круг (или картинка «как есть») при размере 1. Родной `moon-new` (чтение игры 27.11.2026): альфа — полный круг без фазы,
 * 12216 непрозрачных пикселей из 16384, радиус ≈ 62,4 из 64, то есть 0,975 половины квадрата; 0,95 держит размер штатной луны с запасом до края листа.
 */
const FILL = 0.95;
/** Больше родного круга не рисуем: край листа не должен резать картинку ровной линией (`sky-battle-clean`). */
const FILL_MAX = 0.97;
const SAMPLES = 4;
const SOFT_EDGE_PIXELS = 1;

const SIDE_LIMIT = 2048;

/** Ссылка на картинку проекта: sha256 нормализованных пикселей и размер; чужая форма — `null`. */
export function normalizeImageRef(raw) {
  const id =
    typeof raw?.id === "string" && /^[0-9a-f]{64}$/.test(raw.id)
      ? raw.id
      : null;
  const width = Number(raw?.width);
  const height = Number(raw?.height);
  if (!id || !Number.isInteger(width) || !Number.isInteger(height)) return null;
  if (width < 1 || height < 1 || width > SIDE_LIMIT || height > SIDE_LIMIT)
    return null;
  return { id, width, height };
}

/**
 * Байты, по которым считается id картинки (sha256): размер (два u32 LE) и пиксели. Окно хеширует их WebCrypto, главный процесс — `node:crypto`,
 * поэтому формат записан здесь один раз.
 */
export function skyImageHashInput(source) {
  const bytes = new Uint8Array(8 + source.rgba.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, source.width, true);
  view.setUint32(4, source.height, true);
  bytes.set(source.rgba, 8);
  return bytes;
}

/** Способ вписывания в границах: неизвестное — «в круге». */
export const normalizeImageFit = (value) =>
  IMAGE_FITS.includes(value) ? value : "disc";

/** Пиксели картинки в границах: `{ width, height, rgba }` или `null`, если это не картинка. */
export function normalizeImageSource(raw) {
  const width = Number(raw?.width);
  const height = Number(raw?.height);
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > SIDE_LIMIT ||
    height > SIDE_LIMIT
  )
    return null;
  const rgba = raw?.rgba;
  if (
    !(rgba instanceof Uint8Array || rgba instanceof Uint8ClampedArray) ||
    rgba.length !== width * height * 4
  )
    return null;
  return { width, height, rgba };
}

/* sRGB → линейный свет и обратно: таблица на 256 значений вместо степени на каждый пиксель. */
const TO_LINEAR = (() => {
  const table = new Float32Array(256);
  for (let value = 0; value < 256; value += 1) {
    const c = value / 255;
    table[value] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return table;
})();
const toSrgb8 = (linear) => {
  const c = Math.min(Math.max(linear, 0), 1);
  return Math.round(
    255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055),
  );
};

/**
 * Билинейная выборка с прозрачностью `premultiplied`: добавляет в `out` r·a, g·a, b·a, a (линейный свет). Вне картинки — ничего; с `extend` край
 * продолжается (для «в круге»: круг касается границы картинки, и без продолжения полпикселя исходника у границы вышли бы полупрозрачными).
 */
function sampleInto(source, fx, fy, out, extend = false) {
  const { width, height, rgba } = source;
  /* Центры пикселей — на половинках: координата fx в пикселях, где пиксель i занимает [i, i+1). */
  const x = fx - 0.5;
  const y = fy - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  for (let corner = 0; corner < 4; corner += 1) {
    const dx = corner & 1;
    const dy = corner >> 1;
    let px = x0 + dx;
    let py = y0 + dy;
    const weight = (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty);
    if (weight === 0) continue;
    if (px < 0 || py < 0 || px >= width || py >= height) {
      /* За краем картинки — прозрачно (форма «как есть» не растягивается) или, с `extend`, край продолжается. */
      if (!extend) continue;
      px = Math.min(Math.max(px, 0), width - 1);
      py = Math.min(Math.max(py, 0), height - 1);
    }
    const offset = (py * width + px) * 4;
    const alpha = rgba[offset + 3] / 255;
    const w = weight * alpha;
    r += TO_LINEAR[rgba[offset]] * w;
    g += TO_LINEAR[rgba[offset + 1]] * w;
    b += TO_LINEAR[rgba[offset + 2]] * w;
    a += w;
  }
  out[0] += r;
  out[1] += g;
  out[2] += b;
  out[3] += a;
}

/**
 * Лист луны из своей картинки: `{ width, height, rgba }`.
 *
 * `source` — пиксели картинки (`{ width, height, rgba }`, прямая прозрачность); `side` — сторона листа (в игре 128); `size` — размер, как у тел
 * (0,3…1,2; 1 — круг или картинка занимают 0,95 половины квадрата); `rotation` — поворот картинки, градусы против часовой.
 * Нет картинки или она не разобралась — пустой прозрачный квадрат (окно рисует кадр и без неё, пока файл читается).
 */
export function fitImageSheet(
  rawSource,
  { fit = "disc", side = 128, size = 1, rotation = 0 } = {},
) {
  const sheet = Math.max(8, Math.min(1024, Math.round(Number(side) || 128)));
  const rgba = new Uint8ClampedArray(sheet * sheet * 4);
  const source = normalizeImageSource(rawSource);
  if (!source) return { width: sheet, height: sheet, rgba };

  const mode = normalizeImageFit(fit);
  const extent = Math.min(
    FILL *
      (Number.isFinite(Number(size))
        ? Math.min(Math.max(Number(size), 0.3), 1.2)
        : 1),
    FILL_MAX,
  );
  /* Квадратов на пиксель картинки: «в круге» — меньшая сторона на диаметр круга, «как есть» — большая сторона на сторону вписанного квадрата. */
  const scale =
    (2 * extent) /
    (mode === "disc"
      ? Math.min(source.width, source.height)
      : Math.max(source.width, source.height));
  const turn = (-(Number(rotation) || 0) * Math.PI) / 180;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const softness = (SOFT_EDGE_PIXELS * 2) / sheet;
  const inv = 1 / SAMPLES;
  const acc = [0, 0, 0, 0];

  for (let py = 0; py < sheet; py += 1) {
    for (let px = 0; px < sheet; px += 1) {
      acc[0] = 0;
      acc[1] = 0;
      acc[2] = 0;
      acc[3] = 0;
      for (let sy = 0; sy < SAMPLES; sy += 1) {
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          const x = ((px + (sx + 0.5) * inv) / sheet) * 2 - 1;
          const y = 1 - ((py + (sy + 0.5) * inv) / sheet) * 2;
          /* Мягкий край диска: 1 — внутри, 0 — снаружи, между ними пиксель-два перехода. */
          let cover = 1;
          if (mode === "disc") {
            const edge = (extent - Math.hypot(x, y)) / softness + 0.5;
            if (edge <= 0) continue;
            cover = edge >= 1 ? 1 : edge * edge * (3 - 2 * edge);
          }
          const rx = x * cos - y * sin;
          const ry = x * sin + y * cos;
          const before0 = acc[0];
          const before1 = acc[1];
          const before2 = acc[2];
          const before3 = acc[3];
          sampleInto(
            source,
            rx / scale + source.width / 2,
            -ry / scale + source.height / 2,
            acc,
            mode === "disc",
          );
          if (cover !== 1) {
            acc[0] = before0 + (acc[0] - before0) * cover;
            acc[1] = before1 + (acc[1] - before1) * cover;
            acc[2] = before2 + (acc[2] - before2) * cover;
            acc[3] = before3 + (acc[3] - before3) * cover;
          }
        }
      }
      const alpha = acc[3] * inv * inv;
      const offset = (py * sheet + px) * 4;
      if (alpha <= 0.002) continue;
      const mean = 1 / (acc[3] || 1);
      rgba[offset] = toSrgb8(acc[0] * mean);
      rgba[offset + 1] = toSrgb8(acc[1] * mean);
      rgba[offset + 2] = toSrgb8(acc[2] * mean);
      rgba[offset + 3] = Math.round(Math.min(alpha, 1) * 255);
    }
  }
  return { width: sheet, height: sheet, rgba };
}
