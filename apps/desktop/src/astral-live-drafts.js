/*
 * Черновики сохранённых работ как источники наборов Astral ReShade (15.12.2026, круг C10, только альфа).
 *
 * Работа из «Моих работ», которую не поставили в игру, в точках отката не лежит — готовых словарей у неё нет, и набором
 * она не станет. Чтобы стала, на «Сохранить в мои работы» окно просит главный процесс собрать её тем же сборщиком, что и
 * «Применить», только без записи в игру: тот же `plan*` редактора (`ptfx-customizer.js`, `screen-hits-customizer.js`,
 * `wheel-smoke.js`) собирает патч в папке и проверяет его хостом; после проверки одни редакторы папку убирают, другие
 * оставляют, а применять её никто не будет. Здесь в момент проверки (`validate-rpf-patch` — единственное общее место
 * всех `plan*`, у каждого редактора своя уборка) папка копируется в свой каталог черновиков
 * `<хранилище>/astral-live-drafts/<работа>/` — `manifest.json`, `payload/` и `draft.json` (имя, время, семейство).
 * Это не точки отката: их стопка, список установленного и «Снять» черновиков не видят.
 *
 * Правила: одна работа — один черновик (новое сохранение заменяет прежний целиком); общий потолок каталога —
 * `LIVE_WORKS_BUDGET` (256 МБ), лишние старые уходят первыми; сохранение при запущенной игре или без подключённого
 * Astral ReShade ничего не делает (диск зря не тратится) — это решает вызывающий (`astral-reshade-ipc.js`). Сборки идут
 * по одной: тяжёлый `plan*` второй раз параллельно не нужен.
 *
 * Черновик — источник той же формы, что у точки отката (`astral-live-works.js`): `{ id: "draft:<работа>", name, time,
 * family, installedGroups: [], files }`. Групп «уже в игре» у него нет: черновик в игре не стоит; если стоит — его
 * текстуры совпадают с указателем и набора не дают (работа уже набор «установленной» точки отката).
 *
 * Игру модуль не читает и не пишет: `plan*` читает её архивы сам, в игру не пишет.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { LIVE_WORKS_BUDGET } from "@modovik/optimizer/astral-live-pack.js";
import {
  MANIFEST_FILE,
  clip,
  exists,
  manifestFiles,
  readJson,
} from "./astral-live-patch.js";

export const DRAFTS_DIR = "astral-live-drafts";
export const DRAFT_FILE = "draft.json";
export const DRAFT_SCHEMA = 1;
/* Сколько последних черновиков разбирается за раз: как у работ из точек отката. */
export const MAX_DRAFTS = 24;
const STAGE_PREFIX = ".stage-";
const WORK_ID = /^work-[A-Za-z0-9-]{4,80}$/;
const EFFECT_PARTS = new Set(["tracer", "impact", "environment"]);

/*
 * Редакторы, чьи сохранённые работы собираются сами: вид работы (`editor` записи «Моих работ»), семейство патча, модуль
 * и функция плана. Вход плана — то же, что окно шлёт «Применить» (`gameRoot`, `project`), без картинок, которые
 * окно держит отдельно. Работа, которой нужна своя картинка, черновика не получает (`needs`).
 */
export const DRAFT_KINDS = Object.freeze({
  effects: {
    family: "ptfx-patches",
    title: "Эффекты",
    module: "./ptfx-customizer.js",
    plan: "planPtfxCustomization",
  },
  "screen-hits": {
    family: "screen-hit-patches",
    title: "Эффекты попадания на экране",
    module: "./screen-hits-customizer.js",
    plan: "planScreenHits",
    needs: (project) =>
      project?.shape === "own" && !project?.off ? "needs-picture" : "",
  },
  "wheel-smoke": {
    family: "wheel-smoke-patches",
    title: "Дым из-под колёс",
    module: "./wheel-smoke.js",
    plan: "planWheelSmoke",
  },
});

/** Вид черновика для работы «Моих работ» или `null`: редактора нет в таблице, у набора эффектов нет известной части. */
export function draftKind(work) {
  const spec = DRAFT_KINDS[String(work?.editor)];
  if (!spec) return null;
  if (work.editor === "effects" && !EFFECT_PARTS.has(String(work.part)))
    return null;
  return spec;
}

export const draftsRoot = (stateDir) =>
  path.join(path.resolve(String(stateDir)), DRAFTS_DIR);
const draftFolder = (stateDir, workId) =>
  path.join(draftsRoot(stateDir), workId);

/* Снимок работы — объект проекта (строка JSON или уже разобранный); массив и скаляр проектом не бывают. */
const parseState = (state) => {
  let value = state;
  if (typeof state === "string") {
    try {
      value = JSON.parse(state);
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : null;
};

/* ---------------------------------------------------------------- размер и уборка */

async function bytesInside(folder) {
  let total = 0;
  for (const entry of await fs
    .readdir(folder, { withFileTypes: true })
    .catch(() => [])) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) total += await bytesInside(full);
    else if (entry.isFile())
      total += (await fs.stat(full).catch(() => null))?.size ?? 0;
  }
  return total;
}

/** Черновики каталога: `[{ workId, folder, bytes, time, document }]`, без битых (нет `draft.json` или манифеста). */
async function listDrafts(stateDir) {
  const root = draftsRoot(stateDir);
  const drafts = [];
  for (const entry of await fs
    .readdir(root, { withFileTypes: true })
    .catch(() => [])) {
    if (!entry.isDirectory() || entry.name.startsWith(STAGE_PREFIX)) continue;
    const folder = path.join(root, entry.name);
    const document = await readJson(path.join(folder, DRAFT_FILE));
    if (
      document?.schema !== DRAFT_SCHEMA ||
      document.workId !== entry.name ||
      !(await exists(path.join(folder, MANIFEST_FILE)))
    )
      continue;
    drafts.push({
      workId: entry.name,
      folder,
      bytes: await bytesInside(folder),
      time: Number(document.time) || 0,
      document,
    });
  }
  return drafts;
}

/** Сколько байт занимает каталог черновиков. */
export async function draftsBytes(stateDir) {
  return (await listDrafts(stateDir)).reduce(
    (sum, draft) => sum + draft.bytes,
    0,
  );
}

/* Старые недособранные папки (`.stage-*`) — след прерванного сохранения: их время вышло. */
async function sweepStages(root, keep = "") {
  for (const entry of await fs
    .readdir(root, { withFileTypes: true })
    .catch(() => []))
    if (entry.name.startsWith(STAGE_PREFIX) && entry.name !== keep)
      await fs
        .rm(path.join(root, entry.name), { recursive: true, force: true })
        .catch(() => {});
}

/* Потолок каталога: новее — в приоритете; только что сохранённый черновик не уходит. */
async function enforceBudget(stateDir, keepId, budget) {
  const drafts = (await listDrafts(stateDir)).sort(
    (left, right) => right.time - left.time,
  );
  let used = 0;
  const evicted = [];
  for (const draft of drafts) {
    if (draft.workId !== keepId && used + draft.bytes > budget) {
      await fs.rm(draft.folder, { recursive: true, force: true });
      evicted.push(draft.workId);
    } else used += draft.bytes;
  }
  return evicted;
}

/** Убрать черновик работы. Нет такого — `false`. */
export async function dropDraft({ stateDir, workId }) {
  if (!WORK_ID.test(String(workId))) return false;
  const folder = draftFolder(stateDir, workId);
  if (!(await exists(folder))) return false;
  await fs.rm(folder, { recursive: true, force: true });
  return true;
}

/** Работу переименовали: черновик получает новое имя, без новой сборки. */
export async function renameDraft({ stateDir, workId, name }) {
  if (!WORK_ID.test(String(workId))) return false;
  const file = path.join(draftFolder(stateDir, workId), DRAFT_FILE);
  const document = await readJson(file);
  if (document?.schema !== DRAFT_SCHEMA) return false;
  const next = clip(name);
  if (!next || next === document.name) return false;
  const staged = `${file}.${process.pid}.stage`;
  await fs.writeFile(
    staged,
    `${JSON.stringify({ ...document, name: next })}\n`,
  );
  await fs.rename(staged, file);
  return true;
}

/** «Отключить»: каталог черновиков уходит целиком — без Astral ReShade они диск не занимают. */
export async function wipeDrafts(stateDir) {
  await fs.rm(draftsRoot(stateDir), { recursive: true, force: true });
}

/* ---------------------------------------------------------------- сборка */

let queue = Promise.resolve();
/* Сборки по одной: следующая ждёт предыдущую, сбой предыдущей её не отменяет. */
const inTurn = (job) => {
  const next = queue.then(job, job);
  queue = next.catch(() => {});
  return next;
};

async function copyPatch(patch, target) {
  await fs.mkdir(target, { recursive: true });
  await fs.copyFile(
    path.join(patch, MANIFEST_FILE),
    path.join(target, MANIFEST_FILE),
  );
  await fs.cp(path.join(patch, "payload"), path.join(target, "payload"), {
    recursive: true,
    errorOnExist: false,
  });
}

/**
 * Собрать и сохранить черновик работы.
 *
 * @param {{
 *   stateDir: string,
 *   work: { id: string, editor: string, part?: string, name?: string, state: string|object },
 *   gameRoot: string,
 *   context?: object,
 *   budget?: number,
 *   tools?: { load?: (spec: object) => Promise<object>, native?: Function, now?: () => number },
 * }} input
 * @returns {Promise<{ status: "kept"|"skipped"|"failed", reason?: string, bytes?: number, evicted?: string[], error?: string }>}
 */
export function keepDraft({
  stateDir,
  work,
  gameRoot,
  context = {},
  budget = LIVE_WORKS_BUDGET,
  tools = {},
}) {
  return inTurn(async () => {
    const spec = draftKind(work);
    if (!spec) return { status: "skipped", reason: "unsupported" };
    if (!WORK_ID.test(String(work?.id)))
      return { status: "skipped", reason: "bad-work" };
    const project = parseState(work.state);
    if (!project) return { status: "skipped", reason: "bad-state" };
    if (!gameRoot) return { status: "skipped", reason: "no-game" };
    const needs = spec.needs?.(project);
    if (needs) return { status: "skipped", reason: needs };
    const root = draftsRoot(stateDir);
    const stage = path.join(
      root,
      `${STAGE_PREFIX}${process.pid}-${Date.now().toString(36)}`,
    );
    let stashed = false;
    let leftover = "";
    try {
      await fs.mkdir(root, { recursive: true });
      await sweepStages(root);
      const customizer = await (tools.load
        ? tools.load(spec)
        : import(spec.module));
      const baseNative =
        tools.native || (await import("./native-engine.js")).callNativeEngine;
      /* Общее место всех `plan*`: проверка патча хостом. Папка патча к этому моменту собрана и ещё не убрана. */
      const native = async (command, payload, ...rest) => {
        const answer = await baseNative(command, payload, ...rest);
        if (command === "validate-rpf-patch" && payload?.patch && !stashed) {
          leftover = payload.patch;
          await copyPatch(payload.patch, stage);
          stashed = true;
        }
        return answer;
      };
      await customizer[spec.plan]({ gameRoot, project }, context, stateDir, {
        native,
      });
      if (!stashed) return { status: "skipped", reason: "no-patch" };
      const bytes = await bytesInside(stage);
      if (bytes > budget)
        return { status: "skipped", reason: "too-big", bytes };
      if (!(await manifestFiles(stage)).length)
        return { status: "skipped", reason: "no-dictionaries" };
      const time = Number(tools.now?.()) || Date.now();
      await fs.writeFile(
        path.join(stage, DRAFT_FILE),
        `${JSON.stringify({
          schema: DRAFT_SCHEMA,
          workId: work.id,
          editor: work.editor,
          part: String(work.part || ""),
          family: spec.family,
          name: clip(work.name) || clip(project.name) || spec.title,
          time,
        })}\n`,
      );
      /* Прежний черновик той же работы заменяется целиком: сначала убирается, потом новая папка встаёт на его место. */
      const target = draftFolder(stateDir, work.id);
      await fs.rm(target, { recursive: true, force: true });
      await fs.rename(stage, target);
      const evicted = await enforceBudget(stateDir, work.id, budget);
      return { status: "kept", bytes, evicted };
    } catch (error) {
      return {
        status: "failed",
        error: String(error?.message || error).slice(0, 200),
      };
    } finally {
      await fs.rm(stage, { recursive: true, force: true }).catch(() => {});
      /* `planPtfxCustomization` свою папку патча не убирает, а применять её никто не будет: убираем, пока она наша (внутри `*-patches`). */
      if (leftover && /-patches$/i.test(path.basename(path.dirname(leftover))))
        await fs.rm(leftover, { recursive: true, force: true }).catch(() => {});
    }
  });
}

/* ---------------------------------------------------------------- источники */

/**
 * Черновики как источники наборов: новые первыми, не больше `MAX_DRAFTS`. Нет словарей в патче — черновика как бы нет.
 *
 * @param {{ stateDir: string }} input
 */
export async function draftWorkSources({ stateDir }) {
  if (!stateDir) return [];
  const sources = [];
  const newest = (await listDrafts(stateDir)).sort(
    (left, right) => right.time - left.time,
  );
  for (const draft of newest) {
    if (sources.length >= MAX_DRAFTS) break;
    const files = await manifestFiles(draft.folder);
    if (!files.length) continue;
    sources.push({
      id: `draft:${draft.workId}`,
      name:
        clip(draft.document.name) ||
        DRAFT_KINDS[draft.document.editor]?.title ||
        draft.workId,
      time: draft.time,
      family: String(draft.document.family || ""),
      installedGroups: [],
      files,
    });
  }
  return sources;
}
