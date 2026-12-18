/*
 * Предохранитель живой игры: всё, что должно совпасть, прежде чем редактор
 * мастерской напишет что-нибудь в `update.rpf` настоящей установки.
 *
 * Жил внутри `registerIpc` в `main.js` замыканием. Вынесен потому, что это
 * не часть регистрации каналов, а самостоятельное правило с восемью
 * вызывающими и длинным объяснением, зачем оно такое.
 */
import path from "node:path";
import fs from "node:fs/promises";
import {
  inspectModsShadow,
  MODS_SHADOW_ARCHIVE,
} from "@modovik/install-engine";
import { discoverGames } from "@modovik/game-discovery";
import { describeProcess } from "./game-processes.js";
import { blockingGameProcesses } from "./game-edition-processes.js";
import { clearModsShadow } from "./game-loaders.js";

/*
 * Отказы предохранителя (15.12.2026): текст остаётся русским — его узнают журнал и окно, — а код `ASTRAL_*` лежит на ошибке.
 * Окно показывает слова на языке человека по тексту: семейства `game-unconfirmed`, `legacy-only` и `mods-shadow`
 * (`apps/web/src/utils/installFailure.js`), код через границу окон Electron не доезжает.
 */
const guardRefusal = (code, message) =>
  Object.assign(new Error(message), { code });

export async function findGame(targetId) {
  const games = await discoverGames();
  const game = games.find((item) => item.id === String(targetId || ""));
  if (!game)
    throw guardRefusal(
      "ASTRAL_GAME_GONE",
      "Установка GTA V больше не найдена. Выполните повторное сканирование.",
    );
  return game;
}

/** Какие процессы игры запущены: `[{ name, pid }]`; не смогли спросить — пусто. */
export async function runningGameProcesses(game, options = {}) {
  try {
    /* Без игры спрашивать не о чем (как прежде: обращение к `game.executable` падало, ответ был пуст). */
    if (!game) return [];
    /* Только издание цели (`game-edition-processes.js`): открытая Enhanced запись в Legacy не останавливает. */
    return await blockingGameProcesses(game, options);
  } catch {
    return [];
  }
}

export async function gameProcessRunning(game, options = {}) {
  return (await runningGameProcesses(game, options)).length > 0;
}

/*
 * Один предохранитель на все редакторы, которые пишут в `update.rpf`.
 * Проверка одна и та же — подтверждённая Astral папка, издание Legacy и
 * закрытая игра, — и три её копии расходились бы ровно тогда, когда в неё
 * добавили бы четвёртое условие.
 */
/*
 * Тень папки mods проверяется и здесь.
 *
 * Редакторы мастерской пишут в `update/update.rpf` мимо `installPackage`:
 * план уходит нативному хосту командой `install-rpf-patch`, а он адресует
 * архив от корня игры и про слой `mods` не знает вовсе. С копией
 * `mods/update/update.rpf` рядом с загрузчиком такая установка отчитается
 * успехом, запишет точку отката — и в игре не появится. Ровно этим
 * начинаются все жалобы «установилось, а в игре ничего нет».
 *
 * Установщик пакетов эту проверку делает давно
 * (`packages/install-engine/index.js`, ветка `direct-update-entries-v1`);
 * до 2026-09-09 семь из десяти плиток редакторов проходили мимо неё.
 */
const assertNoModsShadow = async (gameRoot, genitive) => {
  /* OpenIV поставили, пока Astral открыт: копию архива убирает сам Astral, а не человек. */
  await clearModsShadow(gameRoot);
  const shadow = await inspectModsShadow(gameRoot, async (file) => {
    try {
      await fs.access(file);
      return true;
    } catch {
      return false;
    }
  });
  if (!shadow.shadowed) return;
  /* Файл называется целиком: «папка mods» человеку — это поиск по диску, а
     путь он открывает в проводнике. Окно показывает его в «Подробностях». */
  const archive = path.join(gameRoot, ...MODS_SHADOW_ARCHIVE.split("/"));
  throw guardRefusal(
    "ASTRAL_MODS_SHADOW",
    `Игра читает ${MODS_SHADOW_ARCHIVE}, а не свой update.rpf: рядом стоит ` +
      `загрузчик (${[...shadow.hooks, ...shadow.plugins].join(", ")}). ` +
      `Уберите копию архива из папки mods или отключите загрузчик — иначе ` +
      `результат ${genitive} в игре не появится. Файл: ${archive}`,
  );
};

/* `deps` — для проверок: `discover` (список игр), `run` (подставной список процессов) и `hung` (подставные сведения о зависшей игре). */
export const legacyRuntimeGuard = (
  genitive,
  subject,
  { discover = discoverGames, run, hung } = {},
) => ({
  assertRuntimeSafety: async (gameRoot) => {
    const games = await discover();
    const game = games.find(
      (item) =>
        path.resolve(item.path).toLowerCase() === gameRoot.toLowerCase(),
    );
    if (!game)
      throw guardRefusal(
        "ASTRAL_GAME_UNCONFIRMED",
        "Папка GTA V Legacy не подтверждена Astral.",
      );
    if (String(game.edition || "Legacy").toLowerCase() !== "legacy")
      throw guardRefusal(
        "ASTRAL_LEGACY_ONLY",
        `${subject} Majestic / GTA5RP поддерживает только GTA V Legacy.`,
      );
    const running = await runningGameProcesses(
      game,
      run === undefined ? {} : { run },
    );
    if (running.length) {
      /* Путь найденного процесса — в журнал, один раз на процесс; отказ его не ждёт. */
      if (run === undefined)
        void import("./game-process-facts.js")
          .then((facts) => facts.noteBlockingProcesses(running))
          .catch(() => {});
      const words = await import("./game-running-refusal.js");
      throw words.gameRunningError(
        `Закройте GTA V и лаунчер проекта перед применением ${genitive}. ` +
          `Найден процесс: ${running.map(describeProcess).join(", ")}.` +
          (run === undefined || hung ? await words.hungNote(hung) : ""),
      );
    }
    await assertNoModsShadow(gameRoot, genitive);
  },
});
