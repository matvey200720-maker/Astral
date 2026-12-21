/*
 * Majestic Launcher и вторая папка: ожидание закрытия лаунчера и плашка «игра запущена не из папки с модами» (журнал игрока 21.12.2026).
 *
 * Игру из Majestic Launcher запускает не `GTA5.exe` из папки игры: лаунчер копирует его в `…\majestic-launcher\Multiplayer\backup\GTA5.exe` и стартует оттуда
 * (PID игры — `…\Multiplayer\backup\GTA5.exe`, а папка игры по клиенту — исходная, из `gameInstall.persisted` лаунчера). Папка рядом с процессом поэтому ничего не
 * говорит о том, откуда читается игра; ответ — путь в настройках лаунчера (`launchersStatus`).
 *
 * Majestic открыт — путь в его настройках не меняется: он держит их в памяти и перепишет файл своими (`launcher-game-paths.js`). Журнал игрока 21.12.2026:
 * три попытки (вторая папка собрана, две подготовки) — три раза «лаунчер открыт, путь не тронут», игра шла из исходной папки без модов, а четвёртой попытки
 * никто не делал: лаунчер у человека не закрывается (окно в трее). Теперь первый такой итог ставит ожидание: раз в `LAUNCHER_WAIT_MS` (медленно, один `tasklist`)
 * спрашиваем снова тем же вызовом, и как только лаунчер закрылся, путь переключается сам — вторая папка собрана ради этого и моды уже в ней. Ожидание снимают:
 * переключение (любой итог, кроме «открыт»), удаление второй папки, «Не ждать» в окне, срок `LAUNCHER_WAIT_LIMIT_MS`. Таймер не держит приложение живым (`unref`),
 * после перезапуска Astral ожидание ставит первая же подготовка или кнопка плашки.
 *
 * Модуль грузится по вызову (`rockstar-delivery.js`, `import()`): на старте главного процесса он не нужен — потолок исходников старта
 * (`tests/main-startup-imports.test.js`, 21.12.2026: 1.0.47 перевалила его на ~5,7 КБ).
 */
import path from "node:path";
import {
  launcherOutcomeLine,
  launcherOutcomeNeedsAction,
} from "./launcher-game-paths.js";
import { rootKey } from "./rockstar-mode/settings.js";

const MAJESTIC_BACKUP_EXE =
  /majestic[^\\/]*[\\/](?:.*[\\/])?multiplayer[\\/]backup[\\/]gta5(?:_enhanced)?\.exe$/i;

/** Процесс запущен лаунчером Majestic (его копия `GTA5.exe` в `Multiplayer\backup`). */
export const isMajesticBackupGame = (file) =>
  MAJESTIC_BACKUP_EXE.test(String(file || ""));

/** Majestic откроет игру из исходной папки этой второй папки (`where` — `original`, `unknown` или не назван), а не из неё. */
export const majesticPointsAtOriginal = (status) =>
  status?.majestic?.state === "elsewhere" &&
  [undefined, "original", "unknown"].includes(status.majestic.where);

const LAUNCHER_WAIT_MS = 15_000;
const LAUNCHER_WAIT_LIMIT_MS = 12 * 60 * 60 * 1000;
/* Путь процесса не меняется за его жизнь: PowerShell зовём один раз на номер, а не на каждый вопрос плашки. Но «пути нет»
   (`null`) — не навсегда: игра, запущенная от администратора, или сбой PowerShell в первый раз давали `null` на всю жизнь процесса,
   и плашки не было, пока игра жива. Безымянный номер переспрашиваем не чаще раза в `PATH_RETRY_MS`: PowerShell дорогой. */
const PATH_RETRY_MS = 30_000;

export function createLauncherWatch({
  launchers,
  record,
  now,
  timers,
  stateDir,
  findGame,
  listGameProcesses,
  readProcessFacts,
  firstLine,
}) {
  const launcherWaits = new Map();

  function stopLauncherWait(copyPath) {
    const key = rootKey(copyPath);
    const wait = launcherWaits.get(key);
    if (!wait) return false;
    timers.clearTimeout(wait.timer);
    launcherWaits.delete(key);
    return true;
  }

  function waitForMajesticClose(copyPath, leave = []) {
    const key = rootKey(copyPath);
    if (launcherWaits.has(key) || typeof launchers.point !== "function") return;
    const wait = { timer: null, startedAt: now().getTime() };
    launcherWaits.set(key, wait);
    const schedule = () => {
      wait.timer = timers.setTimeout(tick, LAUNCHER_WAIT_MS);
      wait.timer?.unref?.();
    };
    const finish = (level, message) => {
      if (launcherWaits.get(key) === wait) launcherWaits.delete(key);
      record({ level, message });
    };
    async function tick() {
      if (launcherWaits.get(key) !== wait) return;
      if (now().getTime() - wait.startedAt > LAUNCHER_WAIT_LIMIT_MS) {
        finish(
          "warn",
          "Majestic Launcher так и не закрылся за 12 часов: путь к игре в нём не переключён, жду только нажатия «Переключить путь»",
        );
        return;
      }
      let outcome;
      try {
        outcome = await launchers.point({
          copyPath,
          stateDir: await stateDir(),
          ...(leave.length ? { leave } : {}),
        });
      } catch (error) {
        finish(
          "warn",
          `Путь к игре в лаунчерах серверов (Majestic закрылся): переключить не вышло — ${firstLine(error)}`,
        );
        return;
      }
      if (launcherWaits.get(key) !== wait) return;
      if (outcome?.majestic === "launcher-open") {
        schedule();
        return;
      }
      finish(
        launcherOutcomeNeedsAction(outcome) ? "warn" : "info",
        `Путь к игре в лаунчерах серверов (Majestic закрылся): ${launcherOutcomeLine(outcome)}`,
      );
    }
    schedule();
    record({
      level: "info",
      message:
        "Majestic Launcher открыт: путь к игре в нём переключу сам, когда он закроется (проверка раз в 15 с, не дольше 12 часов)",
    });
  }

  /**
   * Где стоят лаунчеры и откуда запущена игра — для плашки окна (только чтение). `copy` — вторая папка этой цели и её оригинал;
   * `launchers` — `{ majestic, rage, majesticRunning }` (`launcher-game-paths.js: launchersStatus`); `running` — запущенная игра
   * из исходной папки этой копии: `{ pid, path }` или `null` (игра идёт из папки лаунчера RP или не запущена — плашки нет).
   * Не вторая папка — `null`.
   */
  const askedAbout = new Set();
  const noticedState = new Set();
  const pathOfPid = new Map();
  async function launchCheck({ targetId }) {
    const game = await findGame(targetId).catch(() => null);
    if (!game?.linkedCopy?.source) return null;
    const copy = { path: game.path, original: game.linkedCopy.source };
    const state = launchers.status
      ? await launchers
          .status({ copyPath: copy.path, originalPath: copy.original })
          .catch(() => null)
      : null;
    let running = null;
    /* Строка в журнал о том, что плашка вправе стоять: без неё по журналу не понять, видел ли человек предупреждение (игрок 21.12.2026). Один раз на состояние. */
    if (majesticPointsAtOriginal(state)) {
      const known = `${copy.path}|${state.majestic.path}|${Boolean(state.majesticRunning)}`;
      if (!noticedState.has(known)) {
        noticedState.add(known);
        record({
          level: "warn",
          message: `Majestic Launcher открывает игру из исходной папки ${state.majestic.path || copy.original}, а не из второй ${copy.path}; ${
            state.majesticRunning
              ? "лаунчер открыт: путь переключится, когда он закроется полностью (в трее тоже)"
              : "лаунчер закрыт: путь можно переключить кнопкой"
          }`,
        });
      }
    }
    if (readProcessFacts) {
      const rows = await listGameProcesses([
        "GTA5.exe",
        "GTA5_Enhanced.exe",
      ]).catch(() => []);
      const pids = rows.map((row) => row.pid).filter(Number.isInteger);
      const asked = now().getTime();
      const fresh = pids.filter((pid) => {
        const known = pathOfPid.get(pid);
        return (
          !known || (!known.path && asked - known.askedAt >= PATH_RETRY_MS)
        );
      });
      if (fresh.length) {
        const facts = await readProcessFacts(fresh).catch(() => []);
        const answered = new Set();
        for (const fact of facts) {
          answered.add(fact.pid);
          pathOfPid.set(fact.pid, { path: fact.path || null, askedAt: asked });
        }
        for (const pid of fresh)
          if (!answered.has(pid))
            pathOfPid.set(pid, { path: null, askedAt: asked });
      }
      for (const pid of [...pathOfPid.keys()])
        if (!pids.includes(pid)) pathOfPid.delete(pid);
      const pathOf = (id) => pathOfPid.get(id)?.path || null;
      const fromFolder = pids.find(
        (id) =>
          pathOf(id) &&
          rootKey(path.dirname(pathOf(id))) === rootKey(copy.original),
      );
      /* Majestic стартует копию `GTA5.exe` из своей папки `Multiplayer\backup`: папка процесса — не папка игры (журнал игрока 21.12.2026, сводка клиента:
         «запустил игру из папки: <исходная>»). Игра идёт из исходной папки, если так лаунчер и настроен (`gameInstall.persisted`). */
      const fromMajestic =
        fromFolder === undefined && majesticPointsAtOriginal(state)
          ? pids.find((id) => isMajesticBackupGame(pathOf(id)))
          : undefined;
      const pid = fromFolder ?? fromMajestic;
      if (pid !== undefined) {
        const file = pathOf(pid);
        running =
          fromMajestic !== undefined
            ? { pid, path: file, via: "majestic" }
            : { pid, path: file };
        /* Один раз на процесс: плашка спрашивает снова и снова, журнал — нет. */
        if (!askedAbout.has(pid)) {
          askedAbout.add(pid);
          record({
            level: "warn",
            message:
              fromMajestic !== undefined
                ? `Игра (PID ${pid}) запущена из Majestic Launcher (${file}) из исходной папки ${state.majestic.path || copy.original}: в его настройках путь не на второй папке ${copy.path}, где стоят моды Astral`
                : `Игра (PID ${pid}) запущена из исходной папки ${path.dirname(file)}, а моды Astral стоят во второй папке ${copy.path}`,
          });
        }
      }
    }
    return {
      copy,
      launchers: state,
      running,
      waiting: launcherWaits.has(rootKey(copy.path)),
    };
  }

  return { launchCheck, waitForMajesticClose, stopLauncherWait };
}
