import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import http from "node:http";
import * as childProcess from "node:child_process";
import * as nodeCrypto from "node:crypto";
import { listenOnSafePort } from "./loopback-port.js";
import {
  findInstalledBrowsers,
  readUrlAssociation,
  runTool,
} from "./default-browser.js";
import {
  CALLBACK_PAGE_HEADERS,
  callbackLanguage,
  oauthCallbackPage,
} from "./oauth-callback-page.js";
import {
  POWERSHELL_FIXED_ARGS,
  SCRIPT_CLOSE,
  SCRIPT_OPEN,
  firstFilledLine,
  journal,
  psQuote,
  quoteWindowsArgument,
  runningElevated,
} from "./elevation.js";

/*
 * Открытие ссылок в браузере человека: единая точка для входа, переноса доступа и ссылок окна (`openUrl`), адрес-посредник
 * проводника (`startRelay`) и запасные браузеры. Грузится по первому открытию ссылки, а не на старте главного процесса:
 * статическим `import` в `elevation.js` он перебирал потолок исходников старта (17.12.2026, `main-startup-imports`).
 * В `elevation.js` остался только тонкий `openUrl`, который подгружает этот файл.
 */

export const BROWSER_OPEN_GRACE_MS = 10000;
/* Код отказа `openUrl`, когда ссылку не открыл ни обработчик по умолчанию, ни один из установленных браузеров. */
export const BROWSER_NOT_OPENED = "BROWSER_NOT_OPENED";
/* Всего на одно открытие, считая запасные браузеры: дальше человеку честно говорим «не открылся». */
const OPEN_BUDGET_MS = 40000;
/* Запущенный напрямую браузер, который не выдал ошибку за это время, считается запущенным. */
const PROCESS_STARTED_AFTER_MS = 1200;
/* Ярлык-посредник живёт, пока проводник не прочёл его; без адреса-посредника дольше ждать нечего. */
const SHORTCUT_LIFETIME_MS = 8000;
const SHORTCUT_SCRIPT_TIMEOUT_MS = 15000;
const EXPLORER_OPTIONS = { detached: true, stdio: "ignore", windowsHide: true };
const RELAY_ORIGIN = "http://127.0.0.1";
const WEB_ADDRESS = /^https?:\/\//i;
/* Жизнь адреса-посредника, мс: до первого открытия и после него (перезагрузка и повторная вставка в браузер ещё работают). */
const RELAY_WAIT = { first: 600000, afterOpen: 180000 };

const reasonOf = (failure) =>
  String([failure?.code, failure?.message].find(Boolean) ?? failure);
const dropFile = (file) => fs.rmSync(file, { force: true });

/* Страница на неверный путь адреса-посредника (17.12.2026, тикет: адрес из системного окна «Приложение не найдено» вставили в Chrome — пустой 404 ничего не объяснял). */
const MISMATCH_WORDS = {
  ru: [
    "Ссылка набрана неверно",
    "Вернитесь в Astral, нажмите «Скопировать ссылку» и вставьте её в браузер целиком.",
  ],
  uk: [
    "Посилання введено неправильно",
    "Поверніться до Astral, натисніть «Скопіювати посилання» й вставте його в браузер повністю.",
  ],
  en: [
    "This link isn't quite right",
    "Go back to Astral, press “Copy link” and paste it into the browser in full.",
  ],
  de: [
    "Dieser Link stimmt nicht",
    "Geh zurück zu Astral, drücke „Link kopieren“ und füge ihn vollständig in den Browser ein.",
  ],
  pl: [
    "Ten link jest niepoprawny",
    "Wróć do Astral, naciśnij „Skopiuj link” i wklej go do przeglądarki w całości.",
  ],
  fr: [
    "Ce lien n’est pas correct",
    "Retournez dans Astral, cliquez sur «\u00a0Copier le lien\u00a0» et collez-le en entier dans le navigateur.",
  ],
};

export const mismatchPage = (language) => {
  const lang = MISMATCH_WORDS[language] ? language : "ru";
  return oauthCallbackPage({
    ok: false,
    language: lang,
    words: MISMATCH_WORDS[lang],
  });
};

// Обработчик адреса-посредника: верный GET — переадресация на ссылку входа (первая засчитывается как «браузер пришёл»,
// повторные тоже ведут на неё, пока адрес жив); на всё прочее — 404 со страницей «ссылка набрана неверно».
function relayHandler({ route, target, state, fetched }) {
  const refuse = (request, response) => {
    const language = callbackLanguage(request.headers["accept-language"]);
    response.writeHead(404, CALLBACK_PAGE_HEADERS);
    response.end(
      request.method === "HEAD" ? undefined : mismatchPage(language),
    );
  };
  const redirect = (response) => {
    response.writeHead(302, {
      Location: target,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    });
    response.end();
    fetched();
  };
  return (request, response) => {
    const { pathname } = new URL(request.url || "/", RELAY_ORIGIN);
    const matches =
      !state.closed && request.method === "GET" && pathname === route;
    if (matches) redirect(response);
    else refuse(request, response);
  };
}

export const startRelay = async (
  target,
  {
    lifetimeMs = RELAY_WAIT.first,
    afterOpenMs = RELAY_WAIT.afterOpen,
    createServer = http.createServer,
  } = {},
) => {
  const route = `/open/${nodeCrypto.randomBytes(24).toString("base64url")}`;
  const state = { closed: false, fetchedOnce: false, timer: null };
  const gate = { announce: null, server: null };
  const opened = new Promise((resolve) => {
    gate.announce = resolve;
  });

  const arm = (ms) => {
    clearTimeout(state.timer);
    state.timer = setTimeout(close, ms);
    state.timer.unref?.();
  };
  // Гасит адрес один раз; срок жизни и close() идут через неё. `opened` — «браузер приходил за адресом».
  const close = () => {
    if (state.closed) return;
    state.closed = true;
    clearTimeout(state.timer);
    gate.server.close();
    gate.server.closeAllConnections?.();
    gate.announce(state.fetchedOnce);
  };
  // Браузер пришёл: первый приход — доказательство открытия; адрес живёт ещё `afterOpenMs` (перезагрузка, вставка заново).
  const fetched = () => {
    if (state.closed) return;
    if (!state.fetchedOnce) {
      state.fetchedOnce = true;
      gate.announce(true);
    }
    arm(afterOpenMs);
  };

  gate.server = createServer(relayHandler({ route, target, state, fetched }));
  const port = await listenOnSafePort(gate.server);
  arm(lifetimeMs);

  return { url: `${RELAY_ORIGIN}:${port}${route}`, opened, close };
};

// Запускает проводник с адресом; false, если запуск бросил сразу.
function runExplorer(launch, address) {
  let started = true;
  try {
    const child = launch("explorer.exe", [address], { ...EXPLORER_OPTIONS });
    child.on?.("error", (failure) =>
      journal.warn("ссылка: проводник не запустился", reasonOf(failure)),
    );
    child.unref?.();
  } catch (failure) {
    started = false;
    journal.warn(
      "ссылка: проводник не запустился, открываю напрямую",
      reasonOf(failure),
    );
  }
  return started;
}

// Ждёт, пока браузер придёт за адресом, но не дольше graceMs.
async function browserFetchedLink(link, graceMs) {
  let timer;
  const lapse = new Promise((resolve) => {
    timer = setTimeout(resolve, graceMs, false);
  });
  try {
    return await Promise.race([link.opened, lapse]);
  } finally {
    clearTimeout(timer);
  }
}

// Поднимает одноразовый адрес; null, если не вышло (причина уходит в журнал).
async function tryRelay(relay, url) {
  try {
    return await relay(url);
  } catch (failure) {
    journal.warn(
      "ссылка: одноразовый адрес не поднялся, проводнику уходит сама ссылка",
      reasonOf(failure),
    );
    return null;
  }
}

// Системный обработчик ссылки: успех — он принял, отказ — причина в журнал.
async function openViaShell(shell, url) {
  try {
    await shell.openExternal(url);
    return { opened: true };
  } catch (failure) {
    journal.warn("ссылка: система не открыла ссылку", reasonOf(failure));
    return { opened: false, reason: reasonOf(failure) };
  }
}

// Браузер по умолчанию, как всегда: без прав — системой; из-под администратора — проводником с доказательством от браузера.
async function openByDefault({ shell, url, elevated, launch, relay, graceMs }) {
  if (!elevated()) return openViaShell(shell, url);

  const link = await tryRelay(relay, url);
  if (!runExplorer(launch, link ? link.url : url)) {
    link?.close();
    return openViaShell(shell, url);
  }
  if (!link) return { opened: true };

  const fetched = await browserFetchedLink(link, graceMs);
  if (fetched) {
    journal.info("ссылка: браузер открыл адрес от проводника");
    return { opened: true };
  }
  journal.warn(
    `ссылка: браузер не открыл адрес от проводника за ${Math.round(graceMs / 1000)} с, открываю напрямую`,
  );
  return openViaShell(shell, url);
}

// Запуск программы напрямую: `ok`, пока она не выдала ошибку запуска (нет файла, нет прав).
function startProcess(launch, exe, args) {
  return new Promise((resolve) => {
    const settle = (ok, reason = "") => {
      clearTimeout(timer);
      resolve({ ok, reason });
    };
    const timer = setTimeout(settle, PROCESS_STARTED_AFTER_MS, true);
    try {
      const child = launch(exe, args, { detached: true, stdio: "ignore" });
      child.on?.("error", (failure) => settle(false, reasonOf(failure)));
      child.on?.("spawn", () => settle(true));
      child.unref?.();
    } catch (failure) {
      settle(false, reasonOf(failure));
    }
  });
}

const shortcutScriptLines = (file, exe, argLine) =>
  [].concat(
    SCRIPT_OPEN,
    `  $link = (New-Object -ComObject WScript.Shell).CreateShortcut(${psQuote(file)})`,
    `  $link.TargetPath = ${psQuote(exe)}`,
    `  $link.Arguments = ${psQuote(argLine)}`,
    "  $link.Save()",
    "  Write-Output 'ok'",
    SCRIPT_CLOSE,
  );

// Ярлык на браузер с адресом: проводник запускает его без прав администратора (у программы из-под администратора браузер был бы с правами).
export async function createShortcut(
  { exe, args },
  { run = runTool, tmpdir = os.tmpdir() } = {},
) {
  const file = path.join(
    tmpdir,
    `astral-open-${nodeCrypto.randomBytes(6).toString("hex")}.lnk`,
  );
  const script = shortcutScriptLines(
    file,
    exe,
    args.map(quoteWindowsArgument).join(" "),
  ).join("\n");
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const answer = await run(
    "powershell.exe",
    POWERSHELL_FIXED_ARGS.concat(encoded),
    { timeout: SHORTCUT_SCRIPT_TIMEOUT_MS },
  );
  return firstFilledLine(answer.stdout) === "ok" ? file : null;
}

// Один установленный браузер. Без прав — напрямую; из-под администратора — ярлыком через проводник, а доказательство то же: браузер пришёл за адресом.
async function openInBrowser({
  browser,
  url,
  elevated,
  launch,
  relay,
  graceMs,
  shortcut,
  removeFile,
}) {
  if (!elevated()) {
    const started = await startProcess(launch, browser.exe, [url]);
    return started.ok
      ? { opened: true }
      : { opened: false, reason: started.reason };
  }

  const link = await tryRelay(relay, url);
  const file = await shortcut({
    exe: browser.exe,
    args: [link ? link.url : url],
  }).catch(() => null);
  if (!file) {
    link?.close();
    return { opened: false, reason: "ярлык для проводника не создался" };
  }
  try {
    if (!runExplorer(launch, file)) {
      link?.close();
      return { opened: false, reason: "проводник не запустился" };
    }
    if (!link) {
      setTimeout(() => removeFile(file), SHORTCUT_LIFETIME_MS).unref?.();
      return { opened: true };
    }
    const fetched = await browserFetchedLink(link, graceMs);
    return fetched
      ? { opened: true }
      : {
          opened: false,
          reason: `браузер не пришёл за адресом за ${Math.round(graceMs / 1000)} с`,
        };
  } finally {
    if (link) removeFile(file);
  }
}

const inBounds = (now, deadline) => now() < deadline;

/**
 * Открывает ссылку в браузере человека: единая точка для входа, переноса доступа и ссылок окна.
 * Адреса не http(s) (`steam:`, `ms-settings:`) отдаются системе как раньше.
 *
 * Порядок для http(s): обработчик по умолчанию, если он есть (проверка реестра до открытия: нет обработчика — системное окно
 * «Приложение не найдено» не вызываем вовсе); не открылось или обработчика нет — установленные браузеры по `App Paths`
 * (Edge, Chrome, Firefox, Яндекс, Opera…). Открылось — `{ opened: true, via }`. Ничего не открылось — бросает ошибку с
 * кодом `BROWSER_NOT_OPENED`: окно входа говорит «Браузер не открылся» и даёт скопировать ссылку.
 */
export const openUrl = async (
  shell,
  target,
  { elevated = runningElevated, ...rest } = {},
) => {
  const {
    launch = childProcess.spawn,
    relay = startRelay,
    graceMs = BROWSER_OPEN_GRACE_MS,
  } = rest;
  const {
    association = readUrlAssociation,
    browsers = findInstalledBrowsers,
    shortcut = createShortcut,
  } = rest;
  const {
    removeFile = dropFile,
    now = Date.now,
    budgetMs = OPEN_BUDGET_MS,
  } = rest;
  const url = String(target);
  if (!WEB_ADDRESS.test(url)) return shell.openExternal(url);

  const deadline = now() + budgetMs;
  const way = {
    shell,
    url,
    elevated,
    launch,
    relay,
    graceMs,
    shortcut,
    removeFile,
  };
  const failures = [];

  const chosen = await association().catch(() => ({
    state: "unknown",
    progId: "",
  }));
  const noHandler = chosen.state === "missing";
  if (noHandler) {
    journal.warn(
      "ссылка: в Windows не выбран браузер по умолчанию для http, открываю в установленном браузере",
      chosen.progId || "",
    );
  } else {
    const byDefault = await openByDefault(way);
    if (byDefault.opened) return { opened: true, via: "default" };
    failures.push(`по умолчанию: ${byDefault.reason || "не открылось"}`);
  }

  const installed = await browsers().catch(() => []);
  for (const browser of installed) {
    if (!inBounds(now, deadline)) break;
    const outcome = await openInBrowser({ ...way, browser });
    if (outcome.opened) {
      journal.info(`ссылка: открыта в браузере ${browser.name}`);
      return { opened: true, via: browser.id };
    }
    journal.warn(`ссылка: ${browser.name} не открылся`, outcome.reason || "");
    failures.push(`${browser.id}: ${outcome.reason || "не открылся"}`);
  }

  journal.warn("ссылка: ни один браузер не открылся", failures.join("; "));
  throw Object.assign(
    new Error(
      `Браузер не открылся (${failures.join("; ") || "браузеров не найдено"})`,
    ),
    {
      code: BROWSER_NOT_OPENED,
      failures,
    },
  );
};
