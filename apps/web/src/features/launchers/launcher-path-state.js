/*
 * Плашка «игра запущена не из папки с модами» (журнал игрока 27.11.2026): игра из Rockstar Games Launcher, вторая папка с модами
 * собрана, а запущенная игра — из исходной (Rockstar Launcher всегда запускает исходную, лаунчеры Majestic и RAGE MP — ту, что
 * стоит у них в настройках). Здесь — чистые правила: что показать по ответу главного процесса (`rockstar-delivery.js: launchCheck`).
 *
 * Ответ: `{ copy: { path, original }, launchers: { majestic: { state, where, path }, rage: { state, where, path }, majesticRunning } | null,
 * running: { pid, path } | null } | null`. Состояние лаунчера: `absent` | `on-copy` | `elsewhere`; `where` (независимое чтение 27.11.2026) —
 * куда он смотрит: `copy` | `original` (исходная папка этой копии) | `other` (третья, чужая) | `unset` | `absent` | `unknown`.
 * Без `where` (главный процесс старее окна) лаунчер не на копии читается как смотрящий в исходную папку — прежнее, настойчивое поведение.
 */
export const LAUNCHER_LABELS = Object.freeze({
  majestic: "Majestic Launcher",
  rage: "RAGE MP",
});

/** Лаунчер, что откроет игру из исходной папки этой копии (ради неё копия и делалась): `where` — `original`, `unknown` или не назван. */
const pointsAtOriginal = (launcher) =>
  launcher?.state === "elsewhere" &&
  (launcher.where === undefined ||
    launcher.where === "original" ||
    launcher.where === "unknown");

/** Лаунчеры, что запускают игру из исходной папки вместо второй: `["majestic", "rage"]` без лишних. */
export function wrongLaunchers(check) {
  return Object.keys(LAUNCHER_LABELS).filter((id) =>
    pointsAtOriginal(check?.launchers?.[id]),
  );
}

/** Лаунчеры, настроенные человеком на свою, третью папку: настойчивая плашка им не нужна, хватает спокойной строки. */
export function otherPathLaunchers(check) {
  return Object.keys(LAUNCHER_LABELS).filter(
    (id) =>
      check?.launchers?.[id]?.state === "elsewhere" &&
      check.launchers[id].where === "other" &&
      check.launchers[id].path,
  );
}

/** `Majestic Launcher / RAGE MP` — имена собственные, на всех языках одни. */
export const launcherNames = (ids) =>
  ids.map((id) => LAUNCHER_LABELS[id]).join(" / ");

/** Пары «лаунчер — его путь», по которым «Скрыть» и «Не показывать для этого пути» запоминаются между запусками. */
export const pairKey = (id, folder) =>
  `${id}|${String(folder || "")
    .replaceAll("\\", "/")
    .replace(/\/+$/, "")
    .toLowerCase()}`;
export const pairsOf = (check, ids) =>
  ids.map((id) => pairKey(id, check?.launchers?.[id]?.path));

/**
 * Что показать: `from-original` — игра запущена из исходной папки (самое важное: моды в ней не появятся); `launchers-elsewhere` —
 * игры сейчас нет в исходной папке, но хоть один лаунчер откроет её из исходной, а не из папки с модами; `launcher-other-path` —
 * лаунчер смотрит в чужую третью папку, спокойная строка; `null` — всё в порядке или нечего сказать.
 */
export function noticeKindOf(check) {
  if (!check?.copy) return null;
  if (check.running) return "from-original";
  if (wrongLaunchers(check).length) return "launchers-elsewhere";
  return otherPathLaunchers(check).length ? "launcher-other-path" : null;
}

/** Открытый Majestic держит настройки в памяти и перепишет файл — путь в нём можно менять, только когда он закрыт. */
export const majesticBlocksSwitch = (check) =>
  Boolean(check?.launchers?.majesticRunning) &&
  pointsAtOriginal(check?.launchers?.majestic);

/** Игру запустил Majestic Launcher из своей папки `Multiplayer\backup` (журнал игрока 21.12.2026): папка процесса не папка игры, игра идёт из пути в настройках лаунчера. */
export const runningViaMajestic = (check) => check?.running?.via === "majestic";

/** Главный процесс уже ждёт, пока Majestic закроется, и переключит путь сам (`rockstar-delivery.js: waitForMajesticClose`). */
export const mainIsWaiting = (check) => check?.waiting === true;

/** Итог «Переключить путь» от главного процесса: лаунчер был открыт, путь не тронут. */
export const outcomeWaitsForLauncher = (outcome) =>
  [outcome?.majestic, outcome?.rage].includes("launcher-open");
