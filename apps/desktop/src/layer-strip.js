/*
 * Файл слоя магазина из файла игры: вычёркнуть товар (14.12.2026).
 *
 * Опись слоя (`resources/optimization/inventory.json`) для магазинов хранит не готовые файлы, а
 * правило: какие текстуры — товар (`@modovik/optimizer/shelf-strip.js`). Здесь это правило
 * применяется к файлу из игры игрока: сетки с такими текстурами вычёркиваются на месте
 * (`@modovik/rage-drawable` `stripDrawable`), тени-прокси теряют мелкие тени вещей
 * (`thinSmallPieces`) и светлые пятна теней вещей в самой теневой карте (`clearShadowBlobs`),
 * остальное остаётся как в игре. Файла Rockstar в поставке нет.
 *
 * Правка повторяема: уже вычеркнутый файл (слой стоит, и читается он же) даёт те же байты.
 */

import { deflateRaw } from "@modovik/native-rs";
import { inflateRawNode } from "@modovik/rpf7/node";
import {
  embeddedDictionaryAt,
  stripDrawable,
  thinSmallPieces,
} from "@modovik/rage-drawable/model-strip";
import {
  clearShadowBlobs,
  clearShadowCards,
  emptyBoard,
  sameShadows,
} from "@modovik/rage-drawable/texture-clean";
import { blankTextures } from "@modovik/rage-drawable/texture-blank";
import { jenkinsHash } from "@modovik/ypt";
import { openResourceWith } from "@modovik/ypt/resource-core";
import { hideMloModels } from "./recolor-shops.js";

const HEADER_SIZE = 16;
const compiled = new WeakMap();

/** Правила описи «эта текстура — картинка вещей» в проверку по имени. */
function blankTest(strip) {
  const rules = (strip.blank || []).map((rule) => new RegExp(rule.match, "i"));
  return (name) => rules.some((re) => re.test(String(name)));
}

/**
 * Правила описи «эта текстура — теневая карта комнаты»: по имени текстуры — её правило
 * (`cards` — карточки теней вещей на стенах, доли картинки) или `null`.
 */
function shadowmapRule(strip) {
  const rules = (strip.shadowmap || []).map((rule) => ({
    re: new RegExp(rule.match, "i"),
    cards: rule.cards || [],
  }));
  return (name) => rules.find((rule) => rule.re.test(String(name))) || null;
}

/** Правила описи в проверку «эта сетка — товар»; регулярные выражения собираются один раз. */
function goodsTest(strip) {
  if (!compiled.has(strip)) {
    const rules = (strip.goods || []).map((rule) => ({
      re: new RegExp(rule.match, "i"),
      min: Number(rule.minVertices) || 0,
      max: Number(rule.maxVertices) || Infinity,
    }));
    compiled.set(
      strip,
      ({ texture, vertices }) =>
        texture !== null &&
        rules.some(
          (rule) =>
            rule.re.test(texture) &&
            vertices >= rule.min &&
            vertices <= rule.max,
        ),
    );
  }
  return compiled.get(strip);
}

/**
 * Правило файла сверх общего: `file.goods` — ещё сетки-товар этого файла (те же поля, что у `strip.goods`), с текстурой,
 * которую нельзя вычёркивать по всей игре (общая тёмная древесина, а в этом файле — головные уборы и подошвы).
 */
function fileGoodsTest(strip, file) {
  const common = goodsTest(strip);
  /* `file.keep` — сетки, что в этом файле остаются: на них стоит то, что не убирается. */
  const kept = (file.keep || []).map((rule) => new RegExp(rule.match, "i"));
  const base = kept.length
    ? (mesh) =>
        common(mesh) && !kept.some((re) => re.test(String(mesh.texture)))
    : common;
  if (!file.goods?.length) return base;
  const extra = (file.goods || []).map((rule) => ({
    re: new RegExp(rule.match, "i"),
    min: Number(rule.minVertices) || 0,
    max: Number(rule.maxVertices) || Infinity,
  }));
  return (mesh) =>
    base(mesh) ||
    (mesh.texture !== null &&
      extra.some(
        (rule) =>
          rule.re.test(mesh.texture) &&
          mesh.vertices >= rule.min &&
          mesh.vertices <= rule.max,
      ));
}

/**
 * Мелкие кусочки оснастки без вещей (`file.pieces`: `{ match, maxSize }` — текстура сетки и самый большой размер
 * куска в метрах): подставки без вещей, от которых висят одни штифты. Крупные куски той же сетки остаются.
 */
function piecesTest(rules) {
  const list = rules.map((rule) => ({
    re: new RegExp(rule.match, "i"),
    maxSize: Number(rule.maxSize),
  }));
  return (piece, geometry) =>
    geometry.texture !== null &&
    list.some(
      (rule) => rule.re.test(geometry.texture) && piece.size <= rule.maxSize,
    );
}

// Новые байты модели: заголовок RSC7 из входных байт, тело сжато заново.
function repack(bytes, resource) {
  const { buffer, byteOffset, byteLength } = resource.data;
  const body = deflateRaw(Buffer.from(buffer, byteOffset, byteLength), {
    level: 9,
  });
  const packed = new Uint8Array(HEADER_SIZE + body.length);
  packed.set(bytes.subarray(0, HEADER_SIZE), 0);
  packed.set(body, HEADER_SIZE);
  return packed;
}

/**
 * `file` — запись описи (`name`, `strip: "goods" | "shadow" | "blank" | "shadowmap" | "mlo"`), `strip` — правила описи.
 * `goods` у записи — ещё сетки-товар только этого файла, `keep` — что остаётся вопреки общему списку, `pieces` — мелкие куски
 * оснастки без вещей (см. `fileGoodsTest`, `piecesTest`).
 * `shadowmap` — словарь с теневой картой комнаты: светлые пятна теней вещей стираются из текстуры.
 * `mlo` — файл типов интерьера (`ytyp`): вещи из `file.hide` прячутся в таблице интерьера `file.mlo` (дальность 1 см).
 * `blank` — текстуры с картинкой вещей (одежда на щитах лотка) перерисовываются на месте: остаётся фон.
 * Возвращает `{ empty, bytes, changed }`: `empty` — не осталось ни одной сетки (вместо файла
 * кладётся пустая модель), `changed: false` — вычёркивать нечего, `bytes` — файл как есть.
 * Бросает, если структура файла не та, что ждём: файл остаётся как в игре.
 */
export function stripLayerFile(original, file, strip) {
  const input =
    original instanceof Uint8Array ? original : new Uint8Array(original);
  if (file.strip === "mlo") {
    const done = hideMloModels(input, {
      mlo: jenkinsHash(file.mlo),
      models: file.hide.map((name) => jenkinsHash(name)),
    });
    return { empty: false, bytes: done.bytes, changed: done.changed };
  }
  const kind = /\.yft$/i.test(file.name)
    ? "yft"
    : /\.ytd$/i.test(file.name)
      ? "ytd"
      : "ydr";
  const resource = openResourceWith(input, inflateRawNode);
  if (file.strip === "shadowmap") {
    const ruleOf = shadowmapRule(strip);
    const done = blankTextures(resource, resource.at(resource.root), {
      test: (name) => ruleOf(name) !== null,
      paint: (rgba, width, height, name) =>
        clearShadowCards(
          clearShadowBlobs(rgba, width, height),
          width,
          height,
          ruleOf(name)?.cards,
        ),
      same: sameShadows,
    });
    return done.length
      ? { empty: false, bytes: repack(input, resource), changed: true }
      : { empty: false, bytes: input, changed: false };
  }
  if (file.strip === "blank") {
    const dictionaryAt =
      kind === "ytd"
        ? resource.at(resource.root)
        : embeddedDictionaryAt(resource, kind);
    const done = blankTextures(resource, dictionaryAt, {
      test: blankTest(strip),
      paint: emptyBoard,
    });
    return done.length
      ? { empty: false, bytes: repack(input, resource), changed: true }
      : { empty: false, bytes: input, changed: false };
  }
  if (file.strip === "shadow") {
    const { maxSize, maxVertices } = strip.shadow;
    const result = thinSmallPieces(resource, {
      kind,
      small: (piece) =>
        piece.vertexCount <= maxVertices && piece.size <= maxSize,
    });
    if (result.empty) return { empty: true, bytes: null, changed: true };
    /* Тени вещей запечены и в самой теневой карте — светлые пятна внутри тёмных полей. */
    const dictionaryAt = embeddedDictionaryAt(resource, kind);
    const cleared =
      dictionaryAt < 0
        ? []
        : blankTextures(resource, dictionaryAt, {
            test: () => true,
            paint: clearShadowBlobs,
            same: sameShadows,
          });
    return result.removed || cleared.length
      ? { empty: false, bytes: repack(input, resource), changed: true }
      : { empty: false, bytes: input, changed: false };
  }
  const result = stripDrawable(resource, {
    kind,
    drop: fileGoodsTest(strip, file),
  });
  if (result.empty) return { empty: true, bytes: null, changed: true };
  let thinned = 0;
  if (file.pieces?.length) {
    const thin = thinSmallPieces(resource, {
      kind,
      small: piecesTest(file.pieces),
    });
    if (thin.empty) return { empty: true, bytes: null, changed: true };
    thinned = thin.removed;
  }
  return result.dropped || thinned
    ? { empty: false, bytes: repack(input, resource), changed: true }
    : { empty: false, bytes: input, changed: false };
}
