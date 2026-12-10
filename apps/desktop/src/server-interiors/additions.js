/*
 * «Интерьеры серверов» — слой «добавлено Astral» (27.11.2026): штатные вещи GTA V (покерные столы и колёса фортуны нового казино
 * Majestic, столы и автоматы казино GTA 5 RP), которых нет в файлах сервера, но которые стоят в игре на проекте.
 *
 * Слой пишется ТОЛЬКО по прямому слову работы (`additions: true`) и только у интерьера, у которого слой есть в реестре. Выключен — типы
 * интерьера (`.ytyp`) слоем не трогаются вовсе.
 *
 * Как вещь попадает в комнату. Сущность MLO — запись в `.ytyp` помещения со ссылкой на архетип: добавить её значит вырастить файл типов.
 * Это умеет нативный хост (`compile-mlo-models`, `rage_res::mlo::add_models`: архетип и сущность на модель, комната — по рамке ближе
 * всего к точке; тот же путь, которым арена Majestic ставит свои вещи в залы, и он проверен владельцем в игре). У штатной вещи архетип
 * уже есть в игре, и объявлять его второй раз нельзя, поэтому:
 *   1. хост дописывает в помещение временную модель `astral_srv_add_<n>` в нужной точке — так сущность встаёт в нужную комнату;
 *   2. сущность перенаправляется на штатный архетип, ставится её место и поворот (`patchMloEntities`: поле `archetype`, абсолютные
 *      `position` и `rotation`) — комната, порталы и номер те же.
 * Временный архетип в файле остаётся без сущностей и без модели: игра его не рисует.
 *
 * Поворот вещи помещения в типах записан обратным: для угла θ вокруг оси Z — (0, 0, −sin θ/2, cos θ/2). Слой хранит поворот уже в
 * записанном виде (`rotation`), сборщик его не пересчитывает.
 *
 * В живой игре на сервере не проверено: ставит ли сервер эти вещи сам, видно только в игре — потому слой по умолчанию выключен.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { joaat, mloEntities, readMapTypes } from "../project-interiors/meta.js";
import { patchMloEntities } from "../recolor-shops.js";

const TEMP_PREFIX = "astral_srv_add_";
const COORDINATE = 2000;
/* Дальность прорисовки вещи слоя и флаги сущности — как у вещей арены (`recolor-arenas.js`: `ITEM_LOD`, `entityFlags: 32`). */
const ADDITION_LOD = 150;
const HOST_MODELS = 64;
const ENTITY_FLAGS = 32;
export const ADDITIONS_LIMIT = 400;

const finite = (value) => Number.isFinite(value) && Math.abs(value) < 1e6;
const ARCHETYPE = /^[a-z0-9_]{1,80}$/i;

/** Приводит запись слоя к виду для сборщика; негодная запись — `null` (сборщик называет её в отказе). */
export function normalizeAddition(raw) {
  const position = [raw?.position?.x, raw?.position?.y, raw?.position?.z].map(
    Number,
  );
  const rotation = [
    raw?.rotation?.x,
    raw?.rotation?.y,
    raw?.rotation?.z,
    raw?.rotation?.w,
  ].map(Number);
  const archetype = String(raw?.archetype || "");
  if (
    !ARCHETYPE.test(archetype) ||
    !position.every(
      (value) => finite(value) && Math.abs(value) <= COORDINATE,
    ) ||
    !rotation.every(finite)
  )
    return null;
  /* Помещение — именем (`mlo`) или хешем (`mloHash`: "0x20d72cbc"); у слоя int-data есть оба. */
  const hashText = String(raw?.mloHash || "");
  const mloHash = /^0x[0-9a-f]{1,8}$/i.test(hashText)
    ? Number.parseInt(hashText.slice(2), 16) >>> 0
    : null;
  return {
    archetype,
    mlo: String(raw?.mlo || ""),
    mloHash,
    room: String(raw?.room || ""),
    position,
    rotation,
    why: String(raw?.why || ""),
  };
}

/**
 * Слой из договора int-data: `climb-contract/recolor/server-interiors/additions/index.js` → `serverInteriorAdditions(id)` → `{ items }`. Записи
 * бывают двух видов: новая вещь (архетип, место, поворот) и вещь, что файл сервера уже держит спрятанной на 10 м под полом без комнаты (`index`
 * в файле сервера) — её слой поднимает и привязывает к комнате. Сборщик ставит оба вида одинаково: новая сущность в нужной комнате (хост выбирает
 * комнату по точке); прежняя спрятанная остаётся под полом как была — она и так никому не видна.
 * Слоя нет — `null` (сборщик говорит об этом словами: молча пустой слой был бы обманом, «включено», а вещей нет).
 *
 * Договор берётся по имени пакета, а не относительным путём на четыре уровня вверх в папку пакетов: в упакованном приложении её рядом нет, пакет лежит в
 * `node_modules/@modovik` (разбор 05.12: на упакованной альфе слой не грузился, сбой загрузки уходил в `catch` и выдавал себя за «слоя нет»).
 * Сбой загрузки договора — ошибка, а не «слоя нет»: под `catch` он больше не прячется. Сторож — `tests/desktop-imports-stay-inside.test.js`.
 */
export async function loadAdditions(id) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(id || ""))) return null;
  const module =
    await import("@modovik/climb-contract/recolor/server-interiors/additions");
  const layer = module.serverInteriorAdditions(id);
  if (!Array.isArray(layer?.items)) return null;
  /* Слой «только показ» помечает каждую свою запись: установка их не пишет. */
  return layer.previewOnly
    ? layer.items.map((item) => ({ ...item, previewOnly: true }))
    : layer.items;
}

const typesOf = (bytes) =>
  readMapTypes(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));

/** Помещение в файле типов: `{ archetype, entities }` или `null`. */
function mloIn(types, hash) {
  const archetype = types.archetypes.find(
    (item) => item.mlo && item.name >>> 0 === hash >>> 0,
  );
  return archetype ? { archetype, entities: mloEntities(archetype) } : null;
}

/**
 * Дописывает вещи слоя в помещение `mloHash` файла типов. `items` — записи `normalizeAddition`. `compile` — нативный хост
 * (`compile-mlo-models`). Возвращает `{ bytes, added: [{ archetype, index, room, expectedRoom }] }`; не тронутый файл — те же байты.
 */
export async function addEntities(
  bytes,
  { mloHash, items, compile, work, prefix = TEMP_PREFIX },
) {
  if (!items.length) return { bytes, added: [] };
  if (typeof compile !== "function")
    throw new Error(
      "Нативный хост не подключён: вещи слоя «добавлено Astral» не вписать в помещение — обновите Astral.",
    );
  const before = mloIn(typesOf(bytes), mloHash);
  if (!before)
    throw new Error(
      "Помещения нет в этом файле типов: слой «добавлено Astral» собран для другой версии пака.",
    );
  /* `prefix` — имя временного архетипа: у слоя и у объектов из игры (`game-objects.js`) в одном файле типов имена разные. */
  const tag = (index) => `${prefix}${index}`;
  /* Хост берёт до 64 моделей за запрос: больше — несколькими заходами, каждый поверх итога прежнего. */
  let compiled = bytes;
  for (let from = 0; from < items.length; from += HOST_MODELS) {
    const step = path.join(work, `step-${from}`);
    await fs.mkdir(path.join(step, "base"), { recursive: true });
    const basePath = path.join(step, "base", "types.ytyp");
    await fs.writeFile(basePath, compiled);
    const request = path.join(step, "request.json");
    const models = items
      .slice(from, from + HOST_MODELS)
      .map((item, offset) => ({
        name: tag(from + offset),
        lodDist: ADDITION_LOD,
        bbMin: [-0.5, -0.5, -0.5],
        bbMax: [0.5, 0.5, 0.5],
        flags: 0,
        position: item.position,
        entityFlags: ENTITY_FLAGS,
      }));
    await fs.writeFile(
      request,
      JSON.stringify({
        format: "astral.compile-mlo-models",
        version: 1,
        base: basePath,
        mlo: mloHash >>> 0,
        models,
      }),
    );
    const output = path.join(step, "out", "types.ytyp");
    await compile("compile-mlo-models", { input: request, output });
    compiled = await fs.readFile(output).catch(() => null);
    if (!compiled?.length)
      throw new Error(
        "Вещи слоя «добавлено Astral» не встали в помещение: хост не вернул файл типов.",
      );
  }

  const grown = mloIn(typesOf(compiled), mloHash);
  if (!grown) throw new Error("Хост вернул файл типов без помещения.");
  const edits = [];
  const placed = [];
  items.forEach((item, index) => {
    const temp = joaat(tag(index)) >>> 0;
    /* Новые сущности встают в конец СВОИХ сущностей помещения, а `mloEntities` ставит после своих сущности наборов: порог — число своих до записи (у помещения с наборами,
       как `vw_vwdlc_int_01`, число всех сущностей больше, и новая сущность лежала бы «до порога»). */
    const own = before.archetype.entities.length;
    const at = grown.entities.findIndex(
      (entity, position) =>
        position >= own &&
        position < own + items.length &&
        entity.archetype >>> 0 === temp,
    );
    if (at < 0)
      throw new Error(
        `Вещь «${item.archetype}» слоя не нашлась в помещении после записи.`,
      );
    edits.push({
      index: at,
      expect: temp,
      archetype: joaat(item.archetype),
      position: item.position,
      rotation: item.rotation,
    });
    placed.push({ item, at });
  });
  const patched = patchMloEntities(compiled, [
    { mlo: mloHash >>> 0, entities: edits },
  ]);

  /* Проверка по итогу: каждая вещь — со штатным архетипом, в своём месте и повороте, в какой-то комнате. */
  const final = mloIn(typesOf(patched), mloHash);
  const roomName = (entity) => final.archetype.rooms?.[entity.room]?.name || "";
  const near = (a, b) =>
    a.every((value, axis) => Math.abs(value - b[axis]) < 1e-3);
  const added = placed.map(({ item, at }) => {
    const entity = final.entities[at];
    if (
      !entity ||
      entity.archetype >>> 0 !== joaat(item.archetype) >>> 0 ||
      !near(entity.position, item.position) ||
      !near(entity.rotation, item.rotation)
    )
      throw new Error(
        `Вещь «${item.archetype}» слоя после записи не там, где задано.`,
      );
    return {
      archetype: item.archetype,
      index: at,
      room: roomName(entity),
      expectedRoom: item.room,
      position: entity.position,
      rotation: entity.rotation,
    };
  });
  return { bytes: patched, added };
}
