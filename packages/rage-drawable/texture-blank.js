/*
 * Убрать картинку вещей с текстуры на месте (14.12.2026, слой «Удаление объектов»).
 *
 * На лотке в Венисе одежда висит не моделями, а плоскими картинками на щитах: куртки и
 * майки нарисованы на текстуре стены. Модель вычеркнуть нельзя — пропадёт щит. Поэтому текстура
 * перезаписывается на месте: сверху остаётся фон (стена, кирпич), вещей нет. Размеры,
 * формат и число уровней те же — меняются только байты блоков, указатели не трогаются.
 *
 * Файлов Rockstar в поставке нет: правка делается над файлом игры игрока при установке.
 */

import { buildMipChain, encodeBc7, encodeBlocks } from "@modovik/dds";
import { decodeTextureRef, readTextureDictionaryAt } from "./texture.js";

const SUPPORTED = new Set(["DXT1", "DXT5", "BC7"]);
/** Средняя разница цвета (из 255), в пределах которой картинка уже пустая: повторная правка её не трогает (сжатие и повторное размытие сдвигают цвет на несколько единиц, вещи — на десятки). */
const ALREADY_BLANK = 8;

/** Совпадают ли картинки так, что правка ничего не изменит (цвет — в пределах `ALREADY_BLANK`, альфа — точно). */
function sameBoard(before, after) {
  let color = 0;
  for (let at = 0; at < before.length; at += 4) {
    if (before[at + 3] !== after[at + 3]) return false;
    color +=
      Math.abs(before[at] - after[at]) +
      Math.abs(before[at + 1] - after[at + 1]) +
      Math.abs(before[at + 2] - after[at + 2]);
  }
  return color / ((before.length / 4) * 3) <= ALREADY_BLANK;
}

/** Сжатие одного уровня тем же форматом, что был у текстуры. */
function encodeLevel(format, rgba, width, height) {
  return format === "BC7"
    ? encodeBc7(rgba, width, height)
    : encodeBlocks(format, rgba, width, height);
}

/**
 * Перерисовывает текстуры словаря, имя которых проходит `test(имя)`: `paint(rgba, width,
 * height)` получает верхний уровень и возвращает такую же картинку без вещей; остальные
 * уровни строятся из неё заново. Возвращает названия перерисованных текстур; уже пустая
 * текстура (`same(до, после)` — картинка не изменилась бы; по умолчанию `sameBoard`) не
 * перезаписывается и в список не попадает.
 * Текстура другого формата или обрезанная — исключение: файл остаётся как в игре.
 */
export function blankTextures(
  resource,
  dictionaryAt,
  { test, paint, same = sameBoard },
) {
  const done = [];
  for (const texture of readTextureDictionaryAt(resource, dictionaryAt)) {
    if (!test(texture.name)) continue;
    if (!texture.complete || !SUPPORTED.has(texture.format))
      throw Object.assign(
        new Error(`Текстура ${texture.name}: формат не поддерживается.`),
        { code: "RAGE_STRIP" },
      );
    const top = decodeTextureRef(texture, { level: 0 });
    const painted = paint(top.rgba, top.width, top.height, texture.name);
    /* Уже пустая (слой стоит, и читается он сам): байты остаются как есть, повтор их не меняет. */
    if (same(top.rgba, painted)) continue;
    const chain = buildMipChain(
      painted instanceof Uint8ClampedArray
        ? painted
        : new Uint8ClampedArray(painted),
      top.width,
      top.height,
      texture.levels,
    );
    chain.forEach((level, index) => {
      const bytes = encodeLevel(
        texture.format,
        level.rgba,
        level.width,
        level.height,
      );
      const span = texture.spans[index];
      if (bytes.length !== span.bytes)
        throw Object.assign(
          new Error(
            `Текстура ${texture.name}: уровень ${index} другого размера.`,
          ),
          { code: "RAGE_STRIP" },
        );
      new Uint8Array(
        resource.view.buffer,
        resource.view.byteOffset + texture.dataAt + span.offset,
        span.bytes,
      ).set(bytes);
    });
    done.push(texture.name);
  }
  return done;
}
