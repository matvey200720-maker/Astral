/*
 * Оптика снайперок из файла мода — в прицел игрока (задача владельца 07.12.2026: снайперский прицел ставится из каталога отдельно от
 * прицела для остального оружия). В `hud_reticle.gfx` обе снайперки — два соседних кадра спрайта прицела (135): `WEAPON_SNIPER_HEAVY`
 * и `WEAPON_SNIPER`. Остальные кадры — обычный прицел. Разбор — `docs/reticle-gfx-live.md`.
 *
 * Перенос: кадры оптики мода встают на место кадров оптики файла игрока, со всеми символами, на которые они ссылаются (спрайты,
 * фигуры, встроенные картинки), под свободными номерами. Код класса, обычные кадры и всё остальное в файле игрока не трогаются.
 * Кадры спрайта копятся друг на друге, поэтому на входе в перенесённые кадры глубины файла игрока убираются и ставится полное
 * состояние кадра мода, а на выходе — снова полное состояние следующего кадра файла игрока. Чего перенос честно сделать не может
 * (другая раскладка кадров, текст, морфы, фильтры), он отказывает, и файл не трогается.
 */
import { readShape } from "@modovik/gfx";
import {
  indexSwf,
  parseSwfTags,
  placeObject2,
  readPlacement,
  SWF_TAG,
  swfTag,
  uncompressedScaleform,
} from "./scaleform-swf.js";

export const RETICLE_SPRITE_ID = 135;
export const SNIPER_FRAME_LABELS = Object.freeze(["WEAPON_SNIPER_HEAVY", "WEAPON_SNIPER"]);
/*
 * Первый номер перенесённых символов. Семейства Astral в прицеле кончаются на 64999 (`reticle-gfx-compiler.js`, `kill-marker-gfx.js`),
 * у файлов Rockstar и авторов номера малые. Символ оптики с номером от 65000 значит «оптика перенесена Astral» (`carriesAuthorScope`):
 * так сборка обычного прицела узнаёт, что в игре стоит оптика автора, и не стирает её.
 */
export const AUTHOR_SCOPE_FIRST_ID = 65000;

const FRAME_LABEL = 43;
const REMOVE_OBJECT = 5;
const DEFINE_SCALING_GRID = 78;
const NO_BITMAP = 0xffff;
const SHAPE_TAGS = new Set([2, 22, 32, 83]);
const BITMAP_TAGS = new Set([6, 20, 21, 35, 36]);
const MORPH_TAGS = new Set([46, 84]);
const MAX_ID = 0xfffe;

class TransplantRefusal extends Error {
  constructor(reason) {
    super(`Оптику мода не перенести: ${reason}`);
    this.name = "TransplantRefusal";
    this.code = "RETICLE_SNIPER_TRANSPLANT";
  }
}
const refuse = (reason) => {
  throw new TransplantRefusal(reason);
};

const u16 = (value) => {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16LE(value);
  return bytes;
};

/* Файл, оглавление и кадры спрайта прицела: теги по кадрам, метка кадра. */
function readReticle(input, who) {
  const buffer = uncompressedScaleform(Buffer.from(input));
  const index = indexSwf(buffer);
  const sprite = index.definitions.get(RETICLE_SPRITE_ID);
  if (sprite?.code !== SWF_TAG.DEFINE_SPRITE) refuse(`в ${who} нет спрайта прицела ${RETICLE_SPRITE_ID}`);
  const frames = [[]];
  for (const tag of parseSwfTags(buffer, sprite.payloadStart + 4, sprite.end)) {
    if (tag.code === SWF_TAG.END) break;
    if (tag.code === SWF_TAG.SHOW_FRAME) {
      frames.push([]);
      continue;
    }
    frames.at(-1).push(tag);
  }
  if (!frames.at(-1).length) frames.pop();
  const labels = frames.map((tags) => {
    const label = tags.find((tag) => tag.code === FRAME_LABEL);
    return label ? buffer.subarray(label.payloadStart, label.end).toString("utf8").replace(/\0.*$/s, "") : "";
  });
  const at = labels.indexOf(SNIPER_FRAME_LABELS[0]);
  if (at < 0 || labels[at + 1] !== SNIPER_FRAME_LABELS[1]) refuse(`в ${who} кадры оптики не стоят подряд (${SNIPER_FRAME_LABELS.join(", ")})`);
  return { buffer, index, sprite, frames, at };
}

const isPlace = (tag) => tag.code === SWF_TAG.PLACE_OBJECT2 || tag.code === SWF_TAG.PLACE_OBJECT3;
const isRemove = (tag) => tag.code === SWF_TAG.REMOVE_OBJECT2 || tag.code === REMOVE_OBJECT;
const removedDepth = (buffer, tag) => buffer.readUInt16LE(tag.payloadStart + (tag.code === REMOVE_OBJECT ? 2 : 0));

/*
 * Размещение, которое переносится заново записанным PlaceObject2: без фильтров, смешивания и клип-действий. `ratio` Flash пишет
 * и спрайтам, где он ничего не значит; морфы (где значит) перенос не берёт — см. `MORPH_TAGS`.
 */
function plainPlacement(buffer, tag, who) {
  const placement = readPlacement(buffer, tag);
  if (placement.flags & 0x80) refuse(`в ${who} у кадра оптики клип-действия`);
  if (tag.code !== SWF_TAG.PLACE_OBJECT3) return placement;
  if (placement.flags2 & 0x09) refuse(`в ${who} у кадра оптики фильтр или имя класса`);
  /* Хвост PlaceObject3 (после имени): маска, смешивание, кэш картинкой — с конца тега, клип-действий нет (отказано выше). */
  let end = tag.end;
  if (placement.flags2 & 0x04) {
    end -= 1;
    placement.cacheAsBitmap = buffer[end];
  }
  if (placement.flags2 & 0x02) {
    end -= 1;
    placement.blendMode = buffer[end];
  }
  if (placement.flags & 0x40) placement.clipDepth = buffer.readUInt16LE(end - 2);
  return placement;
}

/* Размещение заново: PlaceObject2, а со смешиванием или кэшем картинкой — PlaceObject3. */
function placeAgain({ depth, characterId, matrix = null, cxform = null, name = "", clipDepth = 0, blendMode, cacheAsBitmap }) {
  if (blendMode === undefined && cacheAsBitmap === undefined) return placeObject2({ depth, characterId, matrix, cxform, name, clipDepth });
  const plain = placeObject2({ depth, characterId, matrix, cxform, name, clipDepth });
  const head = plain.length - plain.readUInt32LE(2) === 6 ? 6 : 2;
  const body = plain.subarray(head);
  const flags2 = (blendMode !== undefined ? 0x02 : 0) | (cacheAsBitmap !== undefined ? 0x04 : 0);
  const tail = [];
  if (blendMode !== undefined) tail.push(blendMode);
  if (cacheAsBitmap !== undefined) tail.push(cacheAsBitmap);
  return swfTag(SWF_TAG.PLACE_OBJECT3, Buffer.concat([body.subarray(0, 1), Buffer.from([flags2]), body.subarray(1), Buffer.from(tail)]));
}

/* Глубины кадра `frame` (сложенные с первого кадра): глубина → { characterId, matrix, cxform, name, clipDepth }. */
function foldState({ buffer, frames }, frame, who) {
  const state = new Map();
  for (let index = 0; index <= frame; index += 1) {
    for (const tag of frames[index]) {
      if (isRemove(tag)) state.delete(removedDepth(buffer, tag));
      else if (isPlace(tag)) {
        const placement = plainPlacement(buffer, tag, who);
        const was = state.get(placement.depth);
        const fresh = placement.characterId !== undefined && !(placement.move && was);
        const next = fresh ? { characterId: placement.characterId } : { ...was };
        if (placement.move && was && placement.characterId !== undefined) next.characterId = placement.characterId;
        for (const key of ["matrix", "cxform", "name", "clipDepth", "blendMode", "cacheAsBitmap"]) if (placement[key] !== undefined) next[key] = placement[key];
        if (next.characterId !== undefined) state.set(placement.depth, next);
      }
    }
  }
  return state;
}

/* Полное состояние кадра заново: сначала убрать прежние глубины, потом поставить всё по порядку глубин. `index` — оглавление файла, чьи это символы. */
function rebuildFrame(previousDepths, state, index, idOf = (id) => id) {
  const tags = [...previousDepths].sort((a, b) => a - b).map((depth) => swfTag(SWF_TAG.REMOVE_OBJECT2, u16(depth), false));
  for (const [depth, entry] of [...state].sort((a, b) => a[0] - b[0])) {
    if (MORPH_TAGS.has(index.definitions.get(entry.characterId)?.code)) refuse(`на глубине ${depth} кадра оптики морф`);
    tags.push(placeAgain({ ...entry, depth, characterId: idOf(entry.characterId) }));
  }
  return tags;
}

const rawTag = (buffer, tag) => buffer.subarray(tag.offset, tag.end);

/* Тег размещения с переписанным номером символа (остальные байты как есть). */
function remappedPlace(buffer, tag, idOf) {
  const placement = readPlacement(buffer, tag);
  if (placement.characterId === undefined) return rawTag(buffer, tag);
  const copy = Buffer.from(rawTag(buffer, tag));
  let at = tag.payloadStart - tag.offset + 3;
  if (tag.code === SWF_TAG.PLACE_OBJECT3) {
    if (placement.className !== undefined) refuse("размещение по имени класса");
    at += 1;
  }
  copy.writeUInt16LE(idOf(placement.characterId), at);
  return copy;
}

/* Символы, которые тянет символ `id` мода: сам он, его размещения (у спрайта), картинки заливок (у фигуры). Порядок — зависимости раньше. */
function collectCharacters(donor, roots) {
  const order = [];
  const seen = new Set();
  const visit = (id) => {
    if (seen.has(id)) return;
    seen.add(id);
    const tag = donor.index.definitions.get(id);
    if (!tag) refuse(`в моде нет символа ${id}`);
    if (tag.code === SWF_TAG.DEFINE_SPRITE) {
      for (const inner of parseSwfTags(donor.buffer, tag.payloadStart + 4, tag.end)) {
        if (!isPlace(inner)) continue;
        const placement = readPlacement(donor.buffer, inner);
        if (placement.characterId !== undefined) visit(placement.characterId);
      }
    } else if (SHAPE_TAGS.has(tag.code)) {
      for (const fill of shapeOf(donor, tag).fills) if (fill.type === "bitmap" && fill.bitmapId !== NO_BITMAP) visit(fill.bitmapId);
    } else if (!BITMAP_TAGS.has(tag.code)) {
      refuse(`в оптике мода символ ${id} вида ${tag.code}: переносятся только спрайты, фигуры и картинки`);
    }
    order.push(id);
  };
  for (const id of roots) visit(id);
  return order;
}

function shapeOf(donor, tag) {
  donor.shapes ??= new Map();
  if (!donor.shapes.has(tag)) donor.shapes.set(tag, readShape(donor.buffer, { code: tag.code, start: tag.payloadStart, end: tag.end }));
  return donor.shapes.get(tag);
}

/* Копия определения мода под новым номером: свой номер, номера картинок в заливках, номера в размещениях спрайта. */
function copiedDefinition(donor, id, idOf) {
  const tag = donor.index.definitions.get(id);
  const payload = Buffer.from(donor.buffer.subarray(tag.payloadStart, tag.end));
  payload.writeUInt16LE(idOf(id), 0);
  if (SHAPE_TAGS.has(tag.code)) {
    for (const fill of shapeOf(donor, tag).fills) {
      if (fill.type === "bitmap" && fill.bitmapId !== NO_BITMAP) payload.writeUInt16LE(idOf(fill.bitmapId), fill.bitmapAt - tag.payloadStart);
    }
    return swfTag(tag.code, payload);
  }
  if (tag.code === SWF_TAG.DEFINE_SPRITE) {
    const inner = parseSwfTags(donor.buffer, tag.payloadStart + 4, tag.end).map((child) =>
      isPlace(child) ? remappedPlace(donor.buffer, child, idOf) : rawTag(donor.buffer, child),
    );
    return swfTag(SWF_TAG.DEFINE_SPRITE, Buffer.concat([payload.subarray(0, 4), ...inner]));
  }
  return swfTag(tag.code, payload);
}

/* Сетки масштабирования (DefineScalingGrid) копируемых символов. */
function scalingGrids(donor, ids, idOf) {
  return donor.index.tags
    .filter((tag) => tag.code === DEFINE_SCALING_GRID && ids.has(donor.buffer.readUInt16LE(tag.payloadStart)))
    .map((tag) => {
      const payload = Buffer.from(donor.buffer.subarray(tag.payloadStart, tag.end));
      payload.writeUInt16LE(idOf(payload.readUInt16LE(0)), 0);
      return swfTag(DEFINE_SCALING_GRID, payload);
    });
}

/**
 * Файл игрока `target` с оптикой снайперок из `donor` (оба — `hud_reticle.gfx`, можно сжатые). Возвращает
 * `{ buffer, copied }` — несжатый файл и сколько символов перенесено. Отказ — `TransplantRefusal` с причиной.
 */
export function transplantSniperFrames(target, donor) {
  const mine = readReticle(target, "файле игрока");
  const theirs = readReticle(donor, "моде");
  const k = mine.at;

  const donorStates = [foldState(theirs, theirs.at, "моде"), foldState(theirs, theirs.at + 1, "моде")];
  const beforeDepths = k > 0 ? foldState(mine, k - 1, "файле игрока").keys() : [];
  const hasAfter = k + 2 < mine.frames.length;
  const afterState = hasAfter ? foldState(mine, k + 2, "файле игрока") : null;

  /* Символы мода: всё, что стоит в обоих кадрах оптики, и что ставят теги второго кадра. */
  const roots = new Set();
  for (const state of donorStates) for (const entry of state.values()) roots.add(entry.characterId);
  for (const tag of theirs.frames[theirs.at + 1]) {
    if (!isPlace(tag)) continue;
    const placement = plainPlacement(theirs.buffer, tag, "моде");
    if (placement.characterId !== undefined) roots.add(placement.characterId);
  }
  const order = collectCharacters(theirs, roots);
  const used = new Set(mine.index.usedIds);
  const ids = new Map();
  /* Номера перенесённых символов — не ниже `AUTHOR_SCOPE_FIRST_ID`: выше всех семейств Astral, и по ним видно, что оптика в файле перенесена. */
  let next = Math.max(AUTHOR_SCOPE_FIRST_ID, Math.max(0, ...used) + 1);
  for (const id of order) {
    while (used.has(next)) next += 1;
    if (next > MAX_ID) refuse("в файле игрока не хватает свободных номеров символов");
    ids.set(id, next);
    used.add(next);
    next += 1;
  }
  const idOf = (id) => {
    if (!ids.has(id)) refuse(`символ ${id} мода не перенесён`);
    return ids.get(id);
  };
  const copied = [...order.map((id) => copiedDefinition(theirs, id, idOf)), ...scalingGrids(theirs, new Set(order), idOf)];

  /* Новый спрайт прицела: кадры до оптики и после следующего — как были, оптика — из мода, кадр после неё — целиком заново. */
  const keep = (tags) => tags.map((tag) => rawTag(mine.buffer, tag));
  const others = (frame) => frame.filter((tag) => !isPlace(tag) && !isRemove(tag));
  const show = swfTag(SWF_TAG.SHOW_FRAME, Buffer.alloc(0), false);
  const body = [];
  mine.frames.forEach((frame, index) => {
    if (index === k) {
      body.push(...keep(others(frame)), ...rebuildFrame(beforeDepths, donorStates[0], theirs.index, idOf));
    } else if (index === k + 1) {
      body.push(
        ...keep(others(frame)),
        ...theirs.frames[theirs.at + 1].filter((tag) => isPlace(tag) || isRemove(tag)).map((tag) => (isPlace(tag) ? remappedPlace(theirs.buffer, tag, idOf) : rawTag(theirs.buffer, tag))),
      );
    } else if (index === k + 2) {
      body.push(...keep(others(frame)), ...rebuildFrame(donorStates[1].keys(), afterState, mine.index));
    } else {
      body.push(...keep(frame));
    }
    body.push(show);
  });
  body.push(swfTag(SWF_TAG.END, Buffer.alloc(0), false));
  const frameCount = mine.buffer.readUInt16LE(mine.sprite.payloadStart + 2);
  const header = Buffer.alloc(4);
  header.writeUInt16LE(RETICLE_SPRITE_ID, 0);
  header.writeUInt16LE(frameCount, 2);
  const sprite = swfTag(SWF_TAG.DEFINE_SPRITE, Buffer.concat([header, ...body]));

  const output = [mine.buffer.subarray(0, mine.index.headerLength)];
  for (const tag of mine.index.tags) {
    if (tag === mine.sprite) output.push(...copied, sprite);
    else output.push(rawTag(mine.buffer, tag));
  }
  const buffer = Buffer.concat(output);
  buffer.writeUInt32LE(buffer.length, 4);
  return { buffer, copied: order.length };
}

/**
 * Стоит ли в файле оптика, перенесённая Astral: в кадрах оптики спрайта прицела стоят символы с номерами от `AUTHOR_SCOPE_FIRST_ID`.
 * Файл не читается или кадров оптики нет — `false`.
 */
export function carriesAuthorScope(input) {
  try {
    const reticle = readReticle(input, "файле игрока");
    return [reticle.at, reticle.at + 1].some((frame) =>
      [...foldState(reticle, frame, "файле игрока").values()].some((entry) => entry.characterId >= AUTHOR_SCOPE_FIRST_ID),
    );
  } catch {
    return false;
  }
}

export { TransplantRefusal };
