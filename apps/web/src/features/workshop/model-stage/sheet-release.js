/*
 * Лист кадра без копии в окне (п.2 ведущей 04.12, память «Снаружи»). Прежде картинка листа (`ImageBitmap`, RGBA) жила в окне всё время, пока жил
 * лист кадра, — и после загрузки на видеокарту, где у неё своя копия: на «Снаружи» больницы 2223 картинки, 1324 МБ RGBA в окне (учёт картинок, 04.12).
 * Лист, у которого есть WebP-байты источника (`sheetBytesOf`, `scene-textures.js`), теперь отпускает картинку сразу после загрузки на видеокарту
 * (`texture.onUpdate`): `close()` и `image = null`, размер остаётся в `userData.released`. Нужна снова (кадр снял лист с видеокарты, `releaseSheets`) —
 * картинка распаковывается из тех же байтов, и three загружает её заново.
 *
 * Что кадр читал из картинки, теперь держит лист:
 *  - выбор поверхности (`pick-surface.js`) — маску альфы `userData.alphaMask`: бит на пиксель, «не дырка» по тому же порогу `PICK_MIN_ALPHA`, что и
 *    чтение пикселя картинки; лист без альфы (WebP без канала альфы — так `sheets.js` пишет непрозрачные листы) несёт маску «непрозрачен везде»;
 *  - видеопамять листа (`sheet-budget.js`) и «есть карта» (`recolor-material.js`: нормали, блеск) — `sheetHasPicture`, `sheetSizeOf`.
 * Отпускание выключает опыт `sheet-images` (`stage-exp.js`): кэш окна и кадр держат картинки, как прежде.
 *
 * Чистый модуль без three и DOM: «лист» — любой объект с `image`, `userData`, `needsUpdate`; маску и распаковку подают снаружи.
 */

/* Прозрачнее — дырка: порог выбора поверхности (`pick-surface.js`), тот же, что у cutout в `recolor-material.js`. */
export const PICK_MIN_ALPHA = 0.35;

/** Маска «лист непрозрачен везде»: выбор поверхности отвечает 1, не читая пикселей. */
export const OPAQUE_MASK = Object.freeze({ opaque: true });

/**
 * Есть ли у WebP канал альфы — по заголовку, без распаковки. `VP8 ` (простой с потерями) — нет; `VP8L` — бит `alpha_is_used`; `VP8X` — флаг ALPHA.
 * Непонятный заголовок — `true`: маску тогда считают по пикселям, ответ не теряется.
 */
export function webpHasAlpha(bytes) {
  const view =
    bytes instanceof Uint8Array
      ? bytes
      : bytes instanceof ArrayBuffer
        ? new Uint8Array(bytes)
        : ArrayBuffer.isView(bytes)
          ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
          : null;
  if (!view || view.length < 21) return true;
  const tag = (at) =>
    String.fromCharCode(view[at], view[at + 1], view[at + 2], view[at + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WEBP") return true;
  const chunk = tag(12);
  if (chunk === "VP8 ") return false;
  if (chunk === "VP8X") return (view[20] & 0x10) !== 0;
  if (chunk === "VP8L" && view.length >= 25 && view[20] === 0x2f)
    return ((view[24] >> 4) & 1) === 1;
  return true;
}

/** Маска из пикселей RGBA (`ImageData.data`): бит «не дырка», если `альфа / 255 >= PICK_MIN_ALPHA` — то же сравнение, что у чтения пикселя. */
export function alphaMaskOf(data, width, height) {
  const bits = new Uint8Array(Math.ceil((width * height) / 8));
  for (let at = 0, pixel = 0; pixel < width * height; pixel += 1, at += 4)
    if (data[at + 3] / 255 >= PICK_MIN_ALPHA)
      bits[pixel >> 3] |= 1 << (pixel & 7);
  return { width, height, bits };
}

/** Ответ маски в точке развёртки: 1 — «не дырка», 0 — дырка. Пиксель — как у чтения картинки (`createAlphaSampler`): развёртка по модулю, строка сверху. */
export function maskAlphaAt(mask, u, v) {
  if (!mask || mask.opaque) return 1;
  const wrap = (value) => value - Math.floor(value);
  const column = Math.min(mask.width - 1, Math.floor(wrap(u) * mask.width));
  const row = Math.min(mask.height - 1, Math.floor(wrap(v) * mask.height));
  const pixel = row * mask.width + column;
  return (mask.bits[pixel >> 3] >> (pixel & 7)) & 1;
}

/** Размер листа: картинка, а у отпущенной — запомненный. */
export function sheetSizeOf(texture) {
  const image = texture?.image;
  if (image && image.width > 0 && image.height > 0)
    return { width: image.width, height: image.height };
  const released = texture?.userData?.released;
  return released ? { width: released.width, height: released.height } : null;
}

/** У листа есть картинка для карты: сама картинка, уровни или отпущенная после загрузки (на видеокарте она есть). */
export const sheetHasPicture = (texture) =>
  Boolean(
    texture?.image || texture?.mipmaps?.length || texture?.userData?.released,
  );

/**
 * Лист пришёл с байтами источника: запомнить байты, завести маску альфы и отпускать картинку после каждой загрузки на видеокарту (`onUpdate` three).
 * Маска листа с альфой считается в потоке (`maskOf(webp)` → маска или `null`, `sheet-mask-thread.js`): распаковка и чтение пикселей — не в главном потоке
 * окна. Пока её нет, картинка держится (выбор поверхности читает её, как прежде); не посчиталась (`null`) — держится всегда. Пришла, а лист уже на
 * видеокарте (`userData.uploaded`) — картинка отпускается тогда. Возвращает обещание маски (лист с альфой) или `null`.
 */
export function adoptSheetBytes(texture, webp, { maskOf = null } = {}) {
  const data = texture.userData;
  data.webp = webp;
  data.uploaded = false;
  texture.onUpdate = () => {
    data.uploaded = true;
    releaseUploadedSheet(texture);
  };
  if (!webpHasAlpha(webp)) {
    data.alphaMask = OPAQUE_MASK;
    return null;
  }
  data.alphaMask = null;
  let asked;
  try {
    asked = Promise.resolve(maskOf ? maskOf(webp) : null);
  } catch {
    asked = Promise.resolve(null);
  }
  const masking = asked.then(
    (mask) => {
      if (data.masking !== masking) return false;
      data.masking = null;
      if (!mask || data.dropped) return false;
      data.alphaMask = mask;
      if (data.uploaded) releaseUploadedSheet(texture);
      return true;
    },
    () => {
      if (data.masking === masking) data.masking = null;
      return false;
    },
  );
  data.masking = masking;
  return masking;
}

/** Загружен на видеокарту — картинку отпустить: `close()`, `image = null`, размер в `userData.released`. Без байтов или маски (не посчиталась) — держать как прежде. */
export function releaseUploadedSheet(texture) {
  const image = texture.image;
  if (!image || !texture.userData.webp || !texture.userData.alphaMask)
    return false;
  texture.userData.released = { width: image.width, height: image.height };
  texture.image = null;
  try {
    image.close?.();
  } catch {
    /* картинка уже закрыта — держать нечего */
  }
  return true;
}

/**
 * Лист сняли с видеокарты, а материал его держит (`releaseSheets`): картинка распаковывается из байтов, и при следующей отрисовке three загрузит её
 * заново. `decode(webp)` → картинка. Одна распаковка на лист; лист выброшен (`dropped`) или картинка уже есть — ничего.
 */
export function restoreReleasedSheet(texture, decode) {
  const data = texture.userData;
  if (!data.released || !data.webp || texture.image) return null;
  if (data.restoring) return data.restoring;
  const restoring = Promise.resolve()
    .then(() => decode(data.webp))
    .then(
      (image) => {
        if (data.restoring !== restoring) return false;
        data.restoring = null;
        if (!image || data.dropped) {
          image?.close?.();
          return false;
        }
        texture.image = image;
        data.released = null;
        texture.needsUpdate = true;
        return true;
      },
      () => {
        if (data.restoring === restoring) data.restoring = null;
        return false;
      },
    );
  data.restoring = restoring;
  return restoring;
}
