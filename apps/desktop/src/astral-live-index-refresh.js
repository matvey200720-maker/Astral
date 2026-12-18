/*
 * После записи приложения в игру — пересобрать указатель штатных текстур Astral ReShade (15.12.2026, только альфа).
 *
 * Работа мастерской, установка из каталога, снятие модов меняют `update.rpf` (а значит и отпечатки исходных текстур
 * в нём), и указатель, построенный до них, описывает уже не тот файл. Главный процесс зовёт `refreshAfterGameWrite`
 * из `onSettled` замка записи в игру (`workshop-operations.js`): вне канала alpha и там, где Astral ReShade не
 * подключён, он ничего не делает, а установщик грузит только когда есть что пересобирать.
 *
 * Не бросает и ничего не показывает человеку: не вышло — метки в записи места остаются старыми, и «Обновить» на
 * вкладке всё равно узнает, что игра сменилась (`astral-live-index-state.js`).
 *
 * Модуль живёт отдельно от `reshade-installer.js`: тот входит в граф канала прежней вкладки (`reshade-ipc.js`), у
 * которого потолок размера (`tests/lazy-channel-graphs.test.js`).
 */

import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { RESHADE_ASTRAL_LIVE_INDEX_FILE as LIVE_INDEX_FILE } from "@modovik/optimizer/astral-reshade-data.js";
import { RESHADE_TARGET_IDS } from "@modovik/optimizer/reshade.js";
import { astralReshadeAllowed } from "./astral-reshade-flag.js";
import { liveIndexInfo, liveIndexStale } from "./astral-live-index-state.js";

const GAME_PROCESSES = ["GTA5.exe", "PlayGTAV.exe"];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * Указатель по файлам игры для установки: `{ status, index }`; `index` — `{ text, info }` или `null`. Статус:
 * `built`; `none` — построить не из чего (нет инструмента, корня игры или архивов); `failed` — инструмент упал
 * или вернул не тот документ. Не бросает: указатель — довесок установки (`reshade-installer.js`, `applyReshade`).
 */
export async function buildLiveIndexFor(gameRoot, tools, env) {
  if (!tools.astralLiveIndex || !gameRoot)
    return { status: "none", index: null };
  try {
    const built = await tools.astralLiveIndex({ gameRoot, env });
    const text = typeof built === "string" ? built : built?.text;
    if (!text) return { status: "none", index: null };
    const document = JSON.parse(text);
    if (document?.schema !== 1 || !Array.isArray(document.groups))
      return { status: "failed", index: null };
    return {
      status: "built",
      index: { text, info: liveIndexInfo(document, gameRoot) },
    };
  } catch {
    return { status: "failed", index: null };
  }
}

/**
 * Пересобрать указатель во всех местах с Astral: пишет только `astral-live-index.json` рядом с установленным;
 * ReShade, дополнение и ini не трогает. Игра запущена — не пишет (`busy`). Метки архивов те же, что при
 * построении, — ничего не делает (`fresh`), если не сказано `force`. Не бросает: `status` — `refreshed`, `fresh`,
 * `absent` (Astral нигде не стоит), `none` (построить не из чего), `failed`, `busy`.
 *
 * @param {object} input `{ gameRoot?, force? }`; корень игры иначе берётся из записи места
 * @param {string} stateDir хранилище Astral
 * @param {object} tools `astralLiveIndex`, `env`, `runningProcesses`
 * @param {object} [reshade] модуль `reshade-installer.js` (по умолчанию грузится здесь)
 */
export async function refreshLiveIndex(
  input,
  stateDir,
  tools = {},
  reshade = null,
) {
  try {
    const installer = reshade ?? (await import("./reshade-installer.js"));
    const { readRecord, writeRecord, backupForeign } = installer;
    const record = await readRecord(stateDir);
    const ids = RESHADE_TARGET_IDS.filter(
      (id) => record.targets[id]?.project?.astral === true,
    );
    if (!ids.length) return { status: "absent", places: [] };
    const running = await (
      tools.runningProcesses ||
      (async (names) =>
        (await import("./game-processes.js")).runningProcessNames(names))
    )(GAME_PROCESSES).catch(() => []);
    if (running.length) return { status: "busy", places: [] };
    const env = tools.env || process.env;
    const gameRoot =
      input?.gameRoot ||
      ids.map((id) => record.targets[id].liveIndex?.gameRoot).find(Boolean) ||
      "";
    /* Метки сходятся — указатель свежий: запись приложения в игру часто ничего не меняет в архивах-источниках. */
    if (input?.force !== true) {
      let stale = false;
      for (const id of ids)
        stale ||= await liveIndexStale(
          record.targets[id].liveIndex || null,
          gameRoot,
        );
      if (!stale) return { status: "fresh", places: [] };
    }
    const live = await buildLiveIndexFor(gameRoot, tools, env);
    if (!live.index) return { status: live.status, places: [] };
    /* Запись перечитывается после построения (~1 с): за это время её мог переписать другой вызов. */
    const fresh = await readRecord(stateDir);
    const places = [];
    try {
      for (const id of ids.filter(
        (item) => fresh.targets[item]?.project?.astral === true,
      )) {
        const entry = fresh.targets[id];
        const folder =
          entry.folder ||
          installer.reshadeTargetFolders({ gameRoot, env })[id]?.folder;
        if (!folder) continue;
        const saved = await backupForeign(
          stateDir,
          id,
          folder,
          LIVE_INDEX_FILE,
          entry,
        );
        const backups = [...(entry.backups || [])];
        if (saved && !backups.some((backup) => backup.path === saved.path))
          backups.push(saved);
        const bytes = Buffer.from(live.index.text, "utf8");
        const full = path.join(folder, LIVE_INDEX_FILE);
        const staged = `${full}.${process.pid}.tmp`;
        await fs.writeFile(staged, bytes);
        await fs.rename(staged, full);
        const hash = sha256(bytes);
        fresh.targets[id] = {
          ...entry,
          backups,
          files: [
            ...(entry.files || []).filter(
              (file) => file.path !== LIVE_INDEX_FILE,
            ),
            { path: LIVE_INDEX_FILE, size: bytes.length, sha256: hash },
          ],
          liveIndex: { ...live.index.info, sha256: hash },
        };
        places.push(id);
      }
    } catch {
      return { status: "failed", places };
    } finally {
      if (places.length) await writeRecord(stateDir, fresh);
    }
    return { status: "refreshed", places };
  } catch {
    return { status: "failed", places: [] };
  }
}

/** `onSettled` в `main.js`: `desktopStorage` — хранилище Astral. */
export const afterGameWrite = (storage) =>
  refreshAfterGameWrite({ installOptions: () => storage().installOptions() });

/* Одна пересборка за раз: записи в игру идут подряд, а построение ~1 с. */
let running = null;

/**
 * Для `onSettled` замка записи в игру (главный процесс).
 *
 * @param {object} options
 * @param {() => Promise<{ stateDir: string }>} options.installOptions хранилище Astral (как у каналов)
 * @param {Function} [options.worksRefresh] сборка наборов работ мастерской (`astral-live-works.js`, круг C9)
 * @returns {Promise<{ status: string, places?: string[] }>}
 */
export async function refreshAfterGameWrite({
  installOptions,
  allowed = astralReshadeAllowed,
  refresh = refreshLiveIndex,
  worksRefresh = async (input) =>
    (await import("./astral-live-works.js")).refreshLiveWorks(input),
  tool = async (request) =>
    (await import("./astral-live-index-tool.js")).createLiveIndexTool()(
      request,
    ),
  tools = {},
}) {
  if (!allowed()) return { status: "off" };
  if (running) return running;
  running = (async () => {
    try {
      const { stateDir } = await installOptions();
      const result = await refresh({}, stateDir, {
        ...tools,
        astralLiveIndex: tools.astralLiveIndex || tool,
      });
      /* Работа, поставленная в игру, — это и «стоит в игре»: наборы мастерской пересобираются по свежему указателю. */
      if (result.status === "refreshed" || result.status === "fresh")
        result.works = await worksRefresh({ stateDir, env: tools.env, tools });
      return result;
    } catch {
      return { status: "failed" };
    } finally {
      running = null;
    }
  })();
  return running;
}
