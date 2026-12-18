/*
 * Переезд УЖЕ стоящих слоёв каталога (вторая фаза переполнения update.rpf, 16.12.2026; первая — `overflow-placement.js`).
 *
 * Первая фаза уводит в носители контейнеры того, что СТАВИТСЯ сейчас. Не хватает и этого (в update.rpf давно лежит слой каталога на
 * гигабайты, а ставится то, что в носитель уехать не может: запись `replace`, регистрации, словари), — тогда место освобождают
 * контейнеры стоящих слоёв: слой ставится заново вместе с этой установкой (`replaceModIds` — он сам), и решатель кладёт его
 * контейнеры по той же очереди носителей (`update2.rpf`, затем полосы). Ничего не снимается без возврата: слой остаётся
 * в игре, просто часть его контейнеров живёт в другом архиве. Порядок «новый старше» не меняется (ряд по `installSeq`,
 * `overflow-order.js`).
 *
 * Модуль чистый: ввода-вывода нет, выбор по размерам и очереди (`planOverflow`), повтор даёт ту же раскладку. Что слой
 * можно поставить заново без повторной загрузки, знает вызывающий (`candidates` — только те, чей пакет есть под рукой).
 * Этот модуль только решает, КОГО переставить; саму переустановку ведёт вызывающий той же дорогой, что и обновление мода.
 */
import {
  planOverflow,
  standingContainersOf,
  updateWritesOf,
} from "./overflow-placement.js";

const OVERFLOW_UPDATE_TARGET = "update/update.rpf";

/** Файлы контейнера как их видит решатель: по одному `import` на имя файла (размер — на первом, остальные — ради имён). */
const filesOfContainer = (container) =>
  (container.leaves?.length ? container.leaves : ["file.bin"]).map(
    (leaf, index) => ({
      target: OVERFLOW_UPDATE_TARGET,
      action: "import",
      entry: `x64/astral/${container.name}/${leaf}`,
      size: index === 0 ? Math.max(0, Number(container.bytes) || 0) : 0,
    }),
  );

const sumBytes = (candidates) =>
  candidates.reduce(
    (sum, mod) =>
      sum +
      (mod.containers || []).reduce(
        (inner, item) => inner + Math.max(0, Number(item.bytes) || 0),
        0,
      ),
    0,
  );

const lengthOf = (carriers, takes) =>
  carriers.map((carrier) => ({
    ...carrier,
    length: Number(carrier.length) + (takes?.[carrier.id]?.takes ?? 0),
  }));

/** Нехватка по решению: сколько не влезает даже без запаса «оставить» (жёсткий предел формата). */
const hardShort = (plan) => plan.shortBytes;

/**
 * Решение о переезде стоящих слоёв. Вход — как у `planOverflow` плюс:
 *  - `installed` — `state.targets[id].installed` (чтобы знать, что стоит и под какими именами, `standingContainersOf`);
 *  - `candidates` — `[{ modId, containers: [{ name, bytes, leaves }] }]`: слои каталога, что стоят в update.rpf целиком и которые
 *    можно поставить заново; `bytes` — сколько контейнер занимает в update.rpf сейчас.
 * Ответ: `{ needed, first, moves, reinstall, shortBytes, satisfied }`:
 *  - `first` — решение первой фазы (`planOverflow` по тому, что ставится);
 *  - `needed` — первой фазы не хватило (`first.shortBytes > 0`), стоящие слои привлекаются;
 *  - `moves` — куда лягут контейнеры стоящих слоёв `[{ modId, name, carrier, bytes }]`; `reinstall` — id слоёв, которые надо поставить заново
 *    (только те, у кого хоть один контейнер уезжает); `shortBytes` — нехватка после обеих фаз; `satisfied` — `shortBytes === 0`.
 */
export function planRelocation({
  incoming = [],
  update = {},
  carriers = [],
  installed = [],
  candidates = [],
  overlap = null,
  keepFreeBytes,
} = {}) {
  const facts = {
    carriers,
    overlap,
    ...(keepFreeBytes === undefined ? {} : { keepFreeBytes }),
  };
  const first = planOverflow({
    ...facts,
    incoming,
    update,
    standing: standingContainersOf(installed),
  });
  const done = (extra = {}) => ({
    needed: false,
    first,
    moves: [],
    reinstall: [],
    shortBytes: hardShort(first),
    satisfied: hardShort(first) === 0,
    ...extra,
  });
  if (!first.needed || hardShort(first) === 0 || !candidates.length)
    return done();

  /* Вторая фаза: первая уже уложила своё (что осталось в update.rpf, остаётся; что уехало, заняло носители). Решатель получает слои,
     что ставятся заново, как входящие: их место в update.rpf освобождено, и они ложатся по очереди с учётом уже занятого. */
  const attempt = (chosen) => {
    const others = new Set(chosen.map((mod) => mod.modId));
    const standing = standingContainersOf(
      installed.filter((item) => !others.has(item?.modId)),
    );
    /* То, что ставится сейчас, тоже будет стоять в игре: его имена контейнеров и файлов для полос — как у стоящего. */
    for (const item of incoming) {
      const writes = updateWritesOf(item?.files || []);
      for (const container of writes.containers.values()) {
        standing.names.add(container.name);
        for (const leaf of container.leaves) standing.leaves.add(leaf);
      }
    }
    return planOverflow({
      ...facts,
      incoming: chosen.map((mod) => ({
        id: mod.modId,
        files: (mod.containers || []).flatMap(filesOfContainer),
      })),
      update: {
        length: Number(update.length || 0) + first.leftBytes,
        releasedBytes: Number(update.releasedBytes || 0) + sumBytes(chosen),
      },
      carriers: lengthOf(carriers, first.carriers),
      standing,
    });
  };
  const everyone = attempt(candidates);
  const movedMods = new Set(everyone.moves.map((move) => move.modId));
  if (!movedMods.size) return done({ needed: true });
  /* Переставляются только слои, у которых что-то уезжает: остальным переустановка ничего не даёт. Повторный расчёт на этом наборе —
     он и есть ответ (набор меньше, значит, уезжающего не меньше нужного, и решатель снова выберет минимум). */
  const chosen = candidates.filter((mod) => movedMods.has(mod.modId));
  const final = attempt(chosen);
  const best = final.moves.length ? final : everyone;
  const reinstall = [...new Set(best.moves.map((move) => move.modId))];
  /* Нехватка после обеих фаз: общая длина = то, что осталось от первой, плюс то, что осталось от стоящих. */
  const shortBytes = Math.max(0, best.shortBytes);
  return {
    needed: true,
    first,
    moves: best.moves,
    reinstall,
    shortBytes,
    satisfied: shortBytes === 0,
  };
}
