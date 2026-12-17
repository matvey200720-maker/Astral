/*
 * Что клиент Majestic сам пишет о запуске и что записано в его лаунчере (разбор игрока 15.12.2026: «моды не ставятся», в выгрузке — только хвост журнала).
 * Голова журнала клиента называет сборку, папку игры («Game path») и версию игры с платформой («Game version: 3337 on Social Club»); prefs лаунчера —
 * путь к игре, откуда он её запускает, и «поддержку модов». Вместе они отвечают на вопрос, из той ли папки играют, куда Astral ставит моды.
 */

const BUILD = /Majestic Multiplayer build #(\S+?),\s*branch\s+(\S+)/;
const GAME_PATH = /\[hooks\]\s*Game path:\s*(.+?)\s*$/m;
const GAME_VERSION = /\[hooks\]\s*Game version:\s*(\d+)\s+on\s+(.+?)\s*$/m;
const ASTRAL_COPY = /\(Astral\)\s*$/i;

/** Сборка, папка игры и версия с платформой из головы журнала клиента; чего нет — `null`. */
export function parseClientHead(text) {
  const head = String(text || "");
  const build = BUILD.exec(head);
  const folder = GAME_PATH.exec(head);
  const version = GAME_VERSION.exec(head);
  return {
    build: build ? build[1] : null,
    branch: build ? build[2] : null,
    gamePath: folder ? folder[1] : null,
    gameVersion: version ? version[1] : null,
    platform: version ? version[2] : null,
  };
}

/** Из текста prefs лаунчера: `{ path, source, modSupport }`; нет файла или он не читается — `null`. */
export function parseLauncherPrefs(text) {
  let data;
  try {
    data = JSON.parse(String(text || ""));
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const persisted = data.gameInstall?.persisted;
  const value = data.settings?.enableModSupport;
  return {
    path:
      typeof persisted?.path === "string" && persisted.path
        ? persisted.path
        : null,
    source:
      typeof persisted?.source === "string" && persisted.source
        ? persisted.source
        : null,
    modSupport: typeof value === "boolean" ? value : null,
  };
}

const normalized = (folder) =>
  String(folder)
    .replace(/[\\/]+/g, "\\")
    .replace(/\\+$/, "")
    .toLowerCase();

/** Строки сводки; пусто, если журнал клиента и prefs ничего не сказали. */
export function majesticClientFactLines({ client = {}, prefs = null } = {}) {
  const lines = [];
  if (client.build)
    lines.push(
      `Клиент Majestic: сборка #${client.build}${client.branch ? `, ветка ${client.branch}` : ""}.`,
    );
  if (client.gameVersion)
    lines.push(
      `Игра по данным клиента: версия ${client.gameVersion}, платформа ${client.platform}.`,
    );
  if (client.gamePath)
    lines.push(
      `Клиент запустил игру из папки: ${client.gamePath}${ASTRAL_COPY.test(client.gamePath) ? " (вторая папка Astral)" : ""}.`,
    );
  if (prefs) {
    const support =
      prefs.modSupport === null
        ? "ключа нет (выключена)"
        : prefs.modSupport
          ? "включена"
          : "выключена";
    lines.push(
      `Лаунчер Majestic: путь к игре ${prefs.path || "не записан"}${prefs.source ? ` (источник: ${prefs.source})` : ""}; поддержка модов: ${support}.`,
    );
    if (prefs.path && client.gamePath) {
      lines.push(
        normalized(prefs.path) === normalized(client.gamePath)
          ? "Путь лаунчера и папка запущенной игры совпадают."
          : "Путь лаунчера и папка запущенной игры НЕ совпадают: моды второй папки Astral игра увидит, только если запущена из неё.",
      );
    }
  }
  return lines;
}
