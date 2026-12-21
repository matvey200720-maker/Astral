import { randomBytes, timingSafeEqual } from "node:crypto";
import { observeIpc } from "./app-log.js";
import { watchHandler } from "./main-watchdog.js";

export function parseDownloadHostAllowlist(value) {
  return String(value || "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

/*
 * Ссылка на YouTube, которую окно отдаёт системному браузеру, когда её открывают новым окном: плеер ролика в рамке
 * (`YoutubeStage.jsx`) — «Смотреть на YouTube», название ролика, канал. Только https и только хосты самого YouTube;
 * всё прочее — пустая строка, и новое окно просто не открывается.
 */
const YOUTUBE_LINK_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]);

export function youtubeLinkOf(raw) {
  try {
    const url = new URL(String(raw || ""));
    if (url.protocol !== "https:" || url.username || url.password) return "";
    return YOUTUBE_LINK_HOSTS.has(url.hostname.toLowerCase()) ? url.toString() : "";
  } catch {
    return "";
  }
}

/*
 * Отказ канала «не открылся update\update.rpf» — словами «в этой копии игры нет update\update.rpf» (журнал игрока
 * 09.12.2026: сырой ENOENT у воды, эффектов и оружия). Один перевод на входе всех каналов вместо правки каждого сборщика.
 * Тут — только дешёвый признак по тексту; проверка диска и сами слова — в `game-update-missing.js`, он грузится
 * `import()` при первом таком отказе (потолок старта: `tests/main-startup-imports.test.js`).
 */
/* Журнал игрока 10.12.2026 (1.0.31): «Базовый RPF-архив для проверки не найден: update/update.rpf» у «Установить», «В update.rpf
   нет ядра частиц» у дыма колёс, «Archive entry was not found: models/…» у одежды — признак шире: любое упоминание update.rpf и
   отказы чтения архивов игры (решает диск или путь записи, `game-update-missing.js`). */
const MENTIONS_GAME_FILES =
  /update\.rpf|Archive (?:entry )?was not found|RPF directory not found|RPF entry not found|Базовый RPF-архив для проверки не найден/i;

/**
 * `gameFolderOf(input)` — папка игры цели запроса, когда окно прислало только `targetId` (установка, план): зовётся лишь после
 * такого отказа и лишь если папки нет ни в тексте, ни в `gameRoot` запроса.
 */
export function withGameUpdateMissingWords(
  handler,
  { gameFolderOf = null } = {},
) {
  return (...args) => {
    const outcome = handler(...args);
    if (!outcome || typeof outcome.then !== "function") return outcome;
    return outcome.then(undefined, async (error) => {
      if (!MENTIONS_GAME_FILES.test(String(error?.message ?? ""))) throw error;
      const { asGameUpdateMissing } = await import("./game-update-missing.js");
      const input = args[1];
      throw await asGameUpdateMissing(error, {
        hint: typeof input?.gameRoot === "string" ? input.gameRoot : null,
        resolve: gameFolderOf ? () => gameFolderOf(input) : null,
      });
    });
  };
}

export function createElectronBoundary({
  ipcMain,
  assertIpcArguments,
  crashGuard = null,
  gameFolderOf = null,
}) {
  const ipcNonce = randomBytes(32).toString("base64url");
  let trustedRendererContents = null;
  let trustedRendererOrigin = "";

  const validNonce = (value) => {
    const supplied = Buffer.from(String(value || ""), "utf8");
    const expected = Buffer.from(ipcNonce, "utf8");
    return (
      supplied.length === expected.length && timingSafeEqual(supplied, expected)
    );
  };

  const allowedRenderer = (raw) => {
    try {
      const url = new URL(raw);
      return url.origin === trustedRendererOrigin;
    } catch {
      return false;
    }
  };

  /*
   * Каналы, чьи модули ещё грузятся (задача 6 ТЗ 08.10, вечер): модули
   * мастерской, публикации и установок подключаются после показа окна
   * (`deferred-ipc.js`), и вызов, пришедший раньше регистрации, ждёт её, а не
   * падает «No handler registered». `expectIpc` ставит ожидание на каналы,
   * которых ещё никто не взял; `settleIpc` после подключения снимает
   * оставшиеся — у них отказ сразу, как и было без ожидания.
   */
  const handled = new Set();
  const waiting = new Map();

  /*
   * Скорость 12.10: окно открывается, пока главный процесс ещё
   * восстанавливает прерванное прошлым запуском (журналы движка, корзина,
   * подмена архивов — разбор состояния установок занимает сотни
   * миллисекунд). Вызовы окна в это время ждут (`holdIpc` → `releaseIpc`),
   * так что ни один обработчик не увидит состояние до восстановления.
   */
  let held = null;
  let release = null;
  const holdIpc = () => {
    if (!held) held = new Promise((resolve) => (release = resolve));
  };
  const releaseIpc = () => {
    const done = release;
    held = null;
    release = null;
    done?.();
  };

  /* Отказ любого канала и ход установки видны в журнале приложения (Т-153);
     замирание главного потока посреди обработчика — тоже (`main-watchdog.js`).
     Запрос к файлам игры, посреди которого Astral дважды умер, третий раз
     отказывает словами (`ipc-crash-guard.js`). */
  /* `hold: false` — канал не читает и не пишет файлы игры (вход, облако, журнал): он отвечает, не дожидаясь восстановления. Сессия, ждавшая сторожа
     носителя, держала заставку на «Проверяем вход» и по-русски валила всё на сеть (журнал владельца 19.12.2026, `docs/beta/incident-2026-12-20-startup-hold.md`). */
  const handleIpc = (channel, handler, { hold = true } = {}) => {
    const observed = watchHandler(
      channel,
      observeIpc(
        channel,
        withGameUpdateMissingWords(
          crashGuard ? crashGuard.wrap(channel, handler) : handler,
          { gameFolderOf },
        ),
      ),
    );
    const guarded = (event, nonce, ...args) => {
      if (!validNonce(nonce)) throw new Error("Invalid IPC capability.");
      assertIpcArguments(channel, args);
      if (held && hold) return held.then(() => observed(event, ...args));
      return observed(event, ...args);
    };
    const pending = waiting.get(channel);
    handled.add(channel);
    if (pending) {
      waiting.delete(channel);
      pending.resolve(guarded);
      return undefined;
    }
    return ipcMain.handle(channel, guarded);
  };

  /* `onCall` — что делать при первом вызове ждущего канала (например,
     начать грузить его модуль сейчас, а не по таймеру). */
  const expectIpc = (channels, { onCall = null } = {}) => {
    for (const channel of channels) {
      if (handled.has(channel) || waiting.has(channel)) continue;
      let resolve;
      let reject;
      const ready = new Promise((ok, fail) => {
        resolve = ok;
        reject = fail;
      });
      ready.catch(() => {});
      try {
        ipcMain.handle(channel, async (event, ...args) => {
          if (waiting.has(channel)) onCall?.(channel);
          return (await ready)(event, ...args);
        });
      } catch {
        /* у канала уже есть свой обработчик мимо границы — ждать нечего */
        continue;
      }
      waiting.set(channel, { resolve, reject });
    }
  };

  /* `filter` — какие из ждущих каналов отказывают (по умолчанию все): модули
     мастерской грузятся по первому вызову, и их каналы ждут дольше прочих. */
  const settleIpc = (filter = () => true) => {
    for (const [channel, pending] of waiting) {
      if (!filter(channel)) continue;
      pending.reject(new Error(`No handler registered for '${channel}'`));
      ipcMain.removeHandler(channel);
      waiting.delete(channel);
    }
  };

  const onIpc = (channel, handler) => {
    handled.add(channel);
    return ipcMain.on(channel, (event, nonce, ...args) => {
      if (!validNonce(nonce)) throw new Error("Invalid IPC capability.");
      assertIpcArguments(channel, args);
      return handler(event, ...args);
    });
  };

  const trusted = (event, handler) => {
    if (
      !trustedRendererContents ||
      event.sender !== trustedRendererContents ||
      event.senderFrame !== event.sender.mainFrame ||
      !allowedRenderer(event.senderFrame?.url)
    ) {
      throw new Error("Недоверенный источник IPC-запроса.");
    }
    return handler();
  };

  const bindRenderer = (webContents, webUrl, { shell = null, openExternal = null } = {}) => {
    trustedRendererContents = webContents;
    trustedRendererOrigin = new URL(webUrl).origin;
    /* Новых окон Electron окно не открывает никогда. Ссылка на YouTube (кнопка «Смотреть на YouTube» и название ролика
       в плеере карточки мода — они открываются новым окном) уходит в системный браузер (владелец 05.12.2026) тем же
       путём, что «открыть ссылку» окна (`openUrl`: из-под администратора — через проводник). `main.js` отдаёт `shell`. */
    if (!openExternal && shell) {
      openExternal = async (url) => (await import("./elevation.js")).openUrl(shell, url);
    }
    webContents.setWindowOpenHandler((details) => {
      const link = openExternal ? youtubeLinkOf(details?.url) : "";
      if (link) Promise.resolve().then(() => openExternal(link)).catch(() => {});
      return { action: "deny" };
    });
    const blockUnexpectedNavigation = (event, target) => {
      if (!allowedRenderer(target)) event.preventDefault();
    };
    webContents.on("will-navigate", blockUnexpectedNavigation);
    webContents.on("will-redirect", blockUnexpectedNavigation);
    webContents.on("will-attach-webview", (event) => event.preventDefault());
  };

  return {
    ipcNonce,
    handleIpc,
    onIpc,
    trusted,
    bindRenderer,
    expectIpc,
    settleIpc,
    holdIpc,
    releaseIpc,
  };
}
