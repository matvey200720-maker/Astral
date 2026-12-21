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

/*
 * Тикет 21.12.2026 («на карте паузы Majestic пропали все значки»): в отчёте игрока нет двух вещей, что клиент пишет в голове журнала, —
 * сколько у видеокарты своей памяти («[hooks] Dedicated VRAM: 7 GB») и какие ресурсы игры он зарегистрировал при запуске
 * («[assets] Registered minimap» и т. д.; в журналах владельца это minimap ×2, hud, graphics, а при поставленных карте и воде ещё
 * плитки карты паузы и десятки waterfog — что именно клиент так отмечает, не доказано). Сводка только пересказывает строки, ничего не выводя
 * из них: что значит список, решает тот, кто читает отчёт.
 */
const VRAM = /\[hooks\]\s*Dedicated VRAM:\s*(\d+(?:[.,]\d+)?)\s*GB/i;
const REGISTERED = /\[assets\]\s*Registered\s+(\S+)/g;
const REGISTERED_GROUPS = 12;

/* Десятки одинаковых имён (waterfog-296, waterfog-296-dx, minimap_0_1, minimap_sea_2_0) сводятся в одну группу со звёздочкой. */
const registeredGroup = (name) =>
  String(name)
    .replace(/-\d+(?:-dx)?$/i, "-*")
    .replace(/_(sea_)?\d+_\d+$/i, (_, sea) => `_${sea || ""}*`);

/** Видеопамять и зарегистрированные клиентом ресурсы из головы журнала; чего нет — `null` и пустой список. */
export function parseClientAssets(text) {
  const head = String(text || "");
  const vram = VRAM.exec(head);
  const counts = new Map();
  for (const match of head.matchAll(REGISTERED)) {
    const group = registeredGroup(match[1]);
    counts.set(group, (counts.get(group) || 0) + 1);
  }
  return {
    vramGb: vram ? Number(vram[1].replace(",", ".")) : null,
    registered: [...counts.entries()].map(([name, count]) => ({ name, count })),
  };
}

/** Строки сводки про видеопамять и зарегистрированные ресурсы; нечего сказать — пусто. */
export function majesticAssetFactLines({
  vramGb = null,
  registered = [],
} = {}) {
  const lines = [];
  if (vramGb !== null)
    lines.push(`Видеопамять по данным клиента Majestic: ${vramGb} ГБ.`);
  if (registered.length) {
    const shown = registered
      .slice(0, REGISTERED_GROUPS)
      .map(({ name, count }) => (count > 1 ? `${name} ×${count}` : name));
    const rest = registered.length - shown.length;
    lines.push(
      `Ресурсы игры, которые клиент Majestic зарегистрировал при запуске («[assets] Registered …»): ${shown.join(", ")}${rest > 0 ? `, ещё ${rest}` : ""}.`,
    );
  }
  return lines;
}
