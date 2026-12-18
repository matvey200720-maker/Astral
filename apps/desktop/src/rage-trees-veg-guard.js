/*
 * Деревья и «Растительность» на папке клиента RAGE MP (GTA 5 RP): запрет до записи (17.12.2026, слово владельца по тикету игрока: «проблема была в растительности и деревьях»).
 *
 * ФАКТ: у игрока на общей папке «Grand Theft Auto V Legacy (Astral)» (в неё смотрят и Majestic, и RAGE MP) клиент RAGE MP падал на загрузке через 1–3 минуты; когда он убрал работы «Деревья» и
 * «Растительность», игра запустилась. Тот же вылет и та же подпись были 09.12 на втором ПК владельца (бисекция сошлась на деревьях). Подпись одна: access violation в memmove (VCRUNTIME140),
 * вызвал `multiplayer.dll`, скрипт `startup`, до сети. Корневая причина не доказана (`docs/tz/2026-12-17-rage-trees-vegetation.md`), поэтому сначала защита: на папке RAGE MP эти две работы
 * не ставятся, а уже поставленные показывают предупреждение и снимаются штатным «Убрать из игры».
 *
 * «Папка RAGE MP» — это папка, на которую смотрит сам клиент: значение `game_v_path` в реестре RAGE MP (`launcher-game-paths.js: rageGamePath`) совпало с папкой, куда Astral хочет писать. Так
 * ловятся и общая папка «(Astral)», куда Astral сам переключает оба лаунчера (`pointLaunchersAt`), и обычная папка игры, на которую RAGE MP смотрит напрямую. Папка только для сюжета и папка только
 * для Majestic не совпадают с `game_v_path` — их запрет не трогает.
 *
 * Модуль грузится по вызову (из обработчиков «Применить» и состояния RAGE MP): в стартовый граф главного процесса он не входит (`tests/main-startup-imports.test.js`).
 *
 * Снять запрет для пробы владельца: `ASTRAL_ALLOW_RAGE_MP_TREES_VEGETATION=allow` в окружении запуска Astral. Ни приложение, ни выпуск этого значения не ставят.
 */

import path from "node:path";

export const RAGE_MP_TREES_CRASH = "RAGE_MP_TREES_CRASH";
export const RAGE_MP_VEGETATION_CRASH = "RAGE_MP_VEGETATION_CRASH";
export const RAGE_MP_CRASH_ALLOW_ENV = "ASTRAL_ALLOW_RAGE_MP_TREES_VEGETATION";

/** Семейство → код отказа и слово в тексте. Код стоит и на ошибке, и в конце текста: через границу окон Electron доезжает только текст (`utils/installFailure.js` узнаёт его по коду). */
export const RAGE_MP_CRASH_FAMILIES = Object.freeze({
  trees: Object.freeze({ code: RAGE_MP_TREES_CRASH, subject: "Деревья" }),
  vegetation: Object.freeze({
    code: RAGE_MP_VEGETATION_CRASH,
    subject: "Растительность",
  }),
});

const samePath = (left, right) =>
  Boolean(left && right) &&
  path.resolve(String(left)).toLowerCase() ===
    path.resolve(String(right)).toLowerCase();

/** Слова отказа (русский текст — окно показывает его на языке человека по семейству `rage-mp-crash`). */
export const rageMpCrashMessage = (family) => {
  const { code, subject } = RAGE_MP_CRASH_FAMILIES[family];
  return `${subject}: на GTA 5 RP (RAGE MP) с этим игра вылетает при загрузке, чиним. Эта папка GTA V — папка клиента RAGE MP, поэтому Astral её не меняет. В игру ничего не записано. (${code})`;
};

const allowed = (env) =>
  String(env?.[RAGE_MP_CRASH_ALLOW_ENV] ?? "")
    .trim()
    .toLowerCase() === "allow";

/** Путь игры в RAGE MP: из реестра (по вызову), в тестах — своя читалка (`readRage`). Нет RAGE MP или сбой чтения — `null`. */
async function readRagePath({ readRage } = {}) {
  try {
    if (readRage) return (await readRage()) ?? null;
    const { rageGamePath } = await import("./launcher-game-paths.js");
    return (await rageGamePath()) ?? null;
  } catch {
    return null;
  }
}

/** Папка `gameRoot` — та, на которую смотрит клиент RAGE MP. Нет клиента, нет пути, сбой чтения — `false` (запрет тогда не нужен: играть на RAGE MP нечем). */
export async function isRageMpGameFolder(gameRoot, deps = {}) {
  if (!String(gameRoot ?? "").trim()) return false;
  return samePath(await readRagePath(deps), gameRoot);
}

/**
 * Какие из папок `roots` — папка RAGE MP: подмножество, в тех же строках, что пришли. Окно по ответу показывает предупреждение у поставленных работ (`getRageMpStatus({ roots })`).
 * Реестр читается один раз на весь список.
 */
export async function rageMpFoldersAmong(roots, deps = {}) {
  const list = (Array.isArray(roots) ? roots : []).filter(
    (root) => typeof root === "string" && root.trim(),
  );
  if (!list.length) return [];
  const rage = await readRagePath(deps);
  return rage ? list.filter((root) => samePath(rage, root)) : [];
}

/**
 * Отказ «Применить» до записи: на папке RAGE MP деревья и «Растительность» не ставятся. `family` — `trees` или `vegetation`.
 * @param {"trees"|"vegetation"} family
 * @param {string} gameRoot папка игры, куда Astral собирается писать
 * @param {{ env?: object, readRage?: () => Promise<string|null> }} [deps]
 */
export async function assertNotRageMpFolder(
  family,
  gameRoot,
  { env = process.env, ...deps } = {},
) {
  const entry = RAGE_MP_CRASH_FAMILIES[family];
  if (!entry) throw new TypeError(`Unknown family: ${family}`);
  if (allowed(env)) return;
  if (!(await isRageMpGameFolder(gameRoot, deps))) return;
  throw Object.assign(new Error(rageMpCrashMessage(family)), {
    code: entry.code,
  });
}

const plain = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const anyOn = (parts) => parts.some((part) => part?.on === true);

/**
 * «Применить» деревьев что-то ставит, а не снимает: пустая работа (ничего не включено) — это снятие, и оно на папке RAGE MP остаётся доступным.
 * Те же признаки, что у окна (`trees-editor/trees-project.js`: `treesLeavesActive`, `treesGarlandsActive`).
 */
export async function treeProjectWrites(project) {
  if (!plain(project)) return false;
  const { normalizeTreeLeaves } = await import("@modovik/tree-fx/leaves.js");
  const leaves = normalizeTreeLeaves(project.leaves);
  if (
    leaves.on === true ||
    anyOn(Object.values(leaves.groups || {})) ||
    anyOn(Object.values(leaves.models || {}))
  )
    return true;
  const garlands = project.garlands;
  if (!plain(garlands)) return false;
  return (
    garlands.on === true ||
    anyOn(Object.values(plain(garlands.groups) ? garlands.groups : {})) ||
    anyOn(Object.values(plain(garlands.models) ? garlands.models : {}))
  );
}

/** Запрет для канала деревьев: проект что-то ставит — проверка папки; снятие проходит. */
export async function assertTreesAllowed(input, deps = {}) {
  if (!(await treeProjectWrites(input?.project))) return;
  await assertNotRageMpFolder("trees", input?.gameRoot, deps);
}
