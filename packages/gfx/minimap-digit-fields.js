/*
 * Поля цифр HP и брони в `minimap.gfx` и их шрифт (13.12.2026, квадратики «□□» вместо цифр).
 *
 * Где поле: своё имя (`healthNum`, `armourNum`) или имя, в которое код фильма пишет `currentHealthValue` / `currentArmourValue`
 * (`readDigitFields` по ленте класса `SETUP_HEALTH_ARMOUR`); под размещением с этим именем — текстовое поле, сразу или в клипе
 * (до трёх уровней), как его находит обложка.
 *
 * Перешивка (`retargetDigitFonts`, слово владельца 13.12: «Да, перешивать»): поле, набранное шрифтом без цифр (`digitlessFaces` из
 * `fonts/digit-font.js`, тот же признак, что у обложки), получает номер шрифта `$Font2_cond`, который фильм уже импортирует. Меняются
 * два байта номера шрифта в `DefineEditText` каждого такого поля, остальное — байт в байт (у сжатого файла — после распаковки:
 * выход несжатый, игра читает оба вида).
 */

import { ACTION, classTapes } from "./avm1.js";
import { readGfx, TAG } from "./file.js";
import { importedNames, readEditText } from "./edit-text.js";
import { readPlacement, readSprite } from "./timeline.js";
import { DIGIT_STAND_IN_FACE } from "./fonts/digit-font.js";

/** Свои имена полей у штатной мини-карты. */
export const MINIMAP_DIGIT_OWN_NAMES = Object.freeze({
  health: "healthNum",
  armour: "armourNum",
});

const DIGIT_SIDES = new Map([
  ["currentHealthValue", "health"],
  ["currentArmourValue", "armour"],
]);

const PLACEMENTS = new Set([
  TAG.PLACE_OBJECT,
  TAG.PLACE_OBJECT2,
  TAG.PLACE_OBJECT3,
]);
const DEPTH_LIMIT = 3;

/** Поля, в которые код пишет числа HP и брони: `{ health, armour }` (имя поля или null); ни одного — null. */
export function readDigitFields(tokens) {
  const found = { health: null, armour: null };
  tokens.forEach((token, at) => {
    const field = tokens[at - 2]?.value;
    if (
      token.value !== "text" ||
      tokens[at - 1]?.op !== ACTION.GET_MEMBER ||
      typeof field !== "string"
    )
      return;
    // Просмотр: пять токенов после text, до первого SET_MEMBER.
    const reach = tokens.slice(at + 1, at + 6);
    const stop = reach.findIndex((next) => next?.op === ACTION.SET_MEMBER);
    const seen = stop < 0 ? reach : reach.slice(0, stop);
    for (const side of seen.map((next) => DIGIT_SIDES.get(next?.value))) {
      if (side && found[side] === null) found[side] = field;
    }
  });
  return Object.values(found).every((one) => one === null) ? null : found;
}

// Размещения спрайта (все кадры) или корня.
function placesOf(gfx, spriteId) {
  const tags =
    spriteId === null ? gfx.tags : readSprite(gfx, spriteId)?.tags || [];
  const out = [];
  for (const tag of tags) {
    if (!PLACEMENTS.has(tag.code)) continue;
    try {
      const placement = readPlacement(gfx.bytes, tag);
      if (placement.characterId !== undefined) out.push(placement);
    } catch {
      /* битое размещение — без него */
    }
  }
  return out;
}

// Текстовое поле под символом: само поле или первое поле в клипе.
function textUnder(gfx, characterId, level = 0) {
  const tag = gfx.definitions.get(characterId);
  if (!tag) return null;
  if (tag.code === TAG.DEFINE_EDIT_TEXT) return tag;
  if (tag.code !== TAG.DEFINE_SPRITE || level >= DEPTH_LIMIT) return null;
  for (const kid of placesOf(gfx, characterId)) {
    const found = textUnder(gfx, kid.characterId, level + 1);
    if (found) return found;
  }
  return null;
}

/** Текстовые поля цифр HP и брони: `[{ side, tag }]` (`side` — health или armour), без повторов. */
export function minimapDigitTexts(gfx) {
  const [tokens] = classTapes(gfx, [
    "SETUP_HEALTH_ARMOUR",
    "SET_PLAYER_HEALTH",
  ]);
  const coded = tokens ? readDigitFields(tokens) : null;
  const sprites = [
    null,
    ...[...gfx.definitions]
      .filter(([, tag]) => tag.code === TAG.DEFINE_SPRITE)
      .map(([id]) => id),
  ];
  const out = [];
  const seen = new Set();
  for (const side of ["health", "armour"]) {
    const names = new Set(
      [MINIMAP_DIGIT_OWN_NAMES[side], coded?.[side]].filter(Boolean),
    );
    for (const spriteId of sprites) {
      for (const placement of placesOf(gfx, spriteId)) {
        if (!names.has(placement.name)) continue;
        const tag = textUnder(gfx, placement.characterId);
        if (!tag || seen.has(tag.start)) continue;
        seen.add(tag.start);
        out.push({ side, tag });
      }
    }
  }
  return out;
}

// Где в теле `DefineEditText` лежит номер шрифта: после номера поля (2 байта), рамки (RECT, длина по первым 5 битам) и двух байтов флагов.
function fontIdOffset(bytes, tag) {
  const bits = bytes[tag.start + 2] >> 3;
  const rectBytes = Math.ceil((5 + 4 * bits) / 8);
  return tag.start + 2 + rectBytes + 2;
}

/**
 * Перешивка полей цифр HP и брони со шрифта без цифр на `$Font2_cond`.
 * `digitless` — имена шрифтов без цифр (`digitlessFaces` библиотеки игры). Ответ: `null` — менять нечего (поля набраны шрифтом с цифрами,
 * полей нет, `$Font2_cond` фильм не импортирует); иначе `{ bytes, fields: [{ side, id, from, to }] }`, `bytes` — несжатый фильм.
 */
export function retargetDigitFonts(
  input,
  { digitless, to = DIGIT_STAND_IN_FACE } = {},
) {
  if (!digitless?.size) return null;
  const gfx = readGfx(input);
  const faces = importedNames(gfx);
  const toId = [...faces].find(([, name]) => name === to)?.[0];
  if (toId === undefined) return null;
  const fields = [];
  for (const { side, tag } of minimapDigitTexts(gfx)) {
    const field = readEditText(gfx.bytes, tag);
    const from = faces.get(field.fontId);
    if (
      field.fontId === null ||
      !from ||
      !digitless.has(from) ||
      field.fontId === toId
    )
      continue;
    fields.push({
      side,
      id: field.id,
      from,
      to,
      at: fontIdOffset(gfx.bytes, tag),
      fontId: field.fontId,
    });
  }
  if (!fields.length) return null;
  const bytes = new Uint8Array(gfx.bytes);
  for (const field of fields) {
    if ((bytes[field.at] | (bytes[field.at + 1] << 8)) !== field.fontId)
      throw new Error(`GFX: номер шрифта поля ${field.id} не на месте.`);
    bytes[field.at] = toId & 0xff;
    bytes[field.at + 1] = toId >> 8;
  }
  return {
    bytes,
    fields: fields.map(({ side, id, from }) => ({ side, id, from, to })),
  };
}
