/*
 * Пересборка пакетов поверх после снятия работ корзиной библиотеки. Отдельно от `layer-works.js`: нужна только при
 * удалении и грузится по вызову — старт главного процесса держит потолок исходников (`main-startup-imports.test.js`).
 */
import { rebuildDependents } from "./layer-works.js";

/* Чьи файлы везут пакеты поверх (те же семьи, что у окна в `recolor.js`). */
const UNDER_ROADS = /^local-legacy-(water|lamp-lights)-/;
const UNDER_TEXTURES =
  /^local-legacy-(zones|factory|hangar|mapping|arenas|megamall|youtool|vinewood|busstops|atms|mslzones|floatlogo|airships|shops|billboards|water|lamp-lights|roads)-/;
const UNDER_VEGETATION =
  /^local-legacy-(zones|factory|hangar|mapping|arenas|megamall|youtool|vinewood|busstops|atms|mslzones|floatlogo|airships|shops|billboards|water|lamp-lights|textures|opt-set|roads)-/;

/** Имена файлов (последнее звено пути записи, строчными), на которые у мода стоят слои в состоянии движка (`target.archives[…].entries[…].layers`). */
export function fileNamesOfMod(target, modId) {
  const names = new Set();
  for (const state of Object.values(target?.archives || {}))
    for (const [entry, record] of Object.entries(state?.entries || {}))
      if ((record?.layers || []).some((layer) => layer?.modId === modId))
        names.add(String(entry).toLowerCase().split("/").pop());
  return names;
}

/**
 * Делят ли снятые моды файлы с пакетом поверх (`standingId`): пакет собран из того, что лежало в игре, и чужую
 * правку на тех же файлах несёт в себе. Нет общих файлов — пакет от снятого не зависит и собирать его заново незачем
 * (тикет «Убрать» у «Арены» шло 1517 с, из них 1387 — пересборка «Ухудшения текстур», 21.12.2026). `known: false` —
 * судить не по чему (у одного из них нет записей в состоянии движка): тогда пересборка идёт как шла, без догадок.
 */
export function sharedFiles(target, removedIds, standingId) {
  const mine = fileNamesOfMod(target, standingId);
  if (!mine.size) return { known: false, names: [] };
  const theirs = new Set();
  for (const id of removedIds)
    for (const name of fileNamesOfMod(target, id)) theirs.add(name);
  if (!theirs.size) return { known: false, names: [] };
  return {
    known: true,
    names: [...mine].filter((name) => theirs.has(name)).sort(),
  };
}

/**
 * Корзина библиотеки сняла работы (`removed` — их id), а пакеты поверх
 * собраны и на их файлах: каждый собирается заново уже без них — той же
 * работой, что стоит. `installed` — что стоит после снятия (`[{ modId }]`),
 * `owners` — как узнать пакет набора по id. Окно получает итоги
 * (`rebuilt`) и не собирает их второй раз; собрать нечем — то, что окно
 * соберёт по своей записи, как раньше.
 *
 * `target` — состояние движка ДО снятия (слои снятых модов ещё в нём): по нему видно, касаются ли снятые файлов
 * пакета поверх. Не касаются — пакет остаётся как есть, пересборка (минуты, у текстур больше двадцати) не нужна;
 * касаются или сведений нет — собирается, как раньше. Что пропущено и почему — строкой в `note`.
 */
export async function rebuildAfterRemoval({
  stateDir,
  targetId,
  gameRoot,
  removed = [],
  installed = [],
  owners = {},
  assertRuntimeSafety = null,
  onStage = null,
  target = null,
  note = (line) => console.warn(`[astral] ${line}`),
}) {
  const gone = removed.map(String);
  const standing = (set) =>
    installed.find((item) => owners[set]?.(item?.modId))?.modId || "";
  const covered = {};
  const want = (set, family) => {
    const modId = standing(set);
    const hit = gone.filter((id) => family.test(id));
    if (!modId || gone.includes(modId) || !hit.length) return;
    const shared = target
      ? sharedFiles(target, hit, modId)
      : { known: false, names: [] };
    if (shared.known && !shared.names.length) {
      note(
        `Пересборка «${set}» после снятия не нужна: снятое (${hit.join(", ")}) не делит с ней файлов.`,
      );
      return;
    }
    covered[set] = shared.known
      ? { files: shared.names.length, why: shared.names.slice(0, 5), modId }
      : { files: 1, modId };
  };
  want("roads", UNDER_ROADS);
  want("textures", UNDER_TEXTURES);
  want("vegetation", UNDER_VEGETATION);
  if (!Object.keys(covered).length) return null;
  return rebuildDependents({
    stateDir,
    targetId,
    gameRoot,
    covered,
    assertRuntimeSafety,
    onStage,
    note,
  });
}
