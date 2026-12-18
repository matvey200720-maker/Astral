/*
 * Служба «Своя модель» NPC в главном процессе (14.12.2026, этап 2): человек выбирает `.glb`, Astral подгоняет его под
 * штатного педа и показывает, что получилось. Файл и готовая модель живут только здесь, в памяти этого запуска: на
 * сервер ничего не уходит, на диск ничего не пишется, окну отдаются числа и контур.
 *
 *   • выбор файла — окно системы (`pickFile`), путь окну не отдаётся: оно видит только имя файла;
 *   • проверки до разбора: расширение `.glb`, размер (`NPC_MODEL_LIMITS.fileBytes`); всё остальное — в читателе;
 *   • разбор, подгонка, упрощение, веса — в потоке тяжёлой работы (`run("npc-custom-prepare", …)`), с отменой;
 *   • рост — ползунок в пределах 0,92…1,08: пересчитывается на готовой модели, без повторного разбора;
 *   • ответы — всегда `{ ok, … }`: отказ — это код (`NPC_OWN_*`, `GLB_*`, `NPC_CUSTOM_*`), текст пишет окно на языке
 *     человека. Русские сообщения читателя наружу не уходят.
 *
 * Установка в игру (17.12.2026): `prepared(id)` отдаёт готовые части и лист цвета — их берёт «Применить» (`npc-ipc.js` →
 * `npc-package.js` → `own-build.js`).
 */

import fs from "node:fs/promises";
import path from "node:path";
import { retuneHeight } from "./height.js";
import { NPC_HEIGHT, NPC_MODEL_LIMITS } from "./limits.js";

/** Коды, которые умеет показать окно; всё прочее приходит как `NPC_OWN_ERROR`. */
export const OWN_MODEL_CODES = Object.freeze([
  "GLB_FORMAT",
  "GLB_VERSION",
  "GLB_COMPRESSED",
  "GLB_EXTERNAL",
  "GLB_LARGE",
  "GLB_TOO_HEAVY",
  "GLB_EMPTY",
  "NPC_CUSTOM_FLAT",
  "NPC_CUSTOM_HEAVY",
  "NPC_CUSTOM_SKELETON",
  "NPC_OWN_EXT",
  "NPC_OWN_BIG",
  "NPC_OWN_READ",
  "NPC_OWN_BUSY",
  "NPC_OWN_NONE",
  "NPC_OWN_FRAME",
  "NPC_OWN_GAME",
  "NPC_OWN_UNKNOWN",
  "NPC_OWN_ERROR",
]);

const KNOWN = new Set(OWN_MODEL_CODES);
/* Подготовленных моделей в памяти не больше: у каждой — части трёх уровней и лист цвета (мегабайты). Старейшая уходит. */
const MAX_PREPARED = 4;
const MODEL_ID = /^[a-z0-9_]{3,48}$/;
const failure = (code) => ({ ok: false, code });

/** Код отказа для окна: известный — как есть, прочее — общий. */
export const codeOf = (error) =>
  KNOWN.has(error?.code) ? error.code : "NPC_OWN_ERROR";

/** Предупреждения читателя без хвоста после двоеточия (`rig-not-humanoid:…`). */
const warningKinds = (warnings) => [
  ...new Set((warnings || []).map((warning) => String(warning).split(":")[0])),
];

/** Что уходит окну: числа отчёта и контуры, без частей модели. */
export function publicState(id, entry) {
  const { report, preview } = entry.result;
  return {
    id,
    fileName: entry.fileName,
    height: {
      ped: report.height.ped,
      before: report.height.before,
      after: report.height.after,
      clamped: report.height.clamped,
      min: NPC_HEIGHT.min,
      max: NPC_HEIGHT.max,
    },
    skeleton: report.skeleton,
    skinning: report.skinning,
    orient: {
      how: report.orient.how,
      confident: report.orient.confident,
      turned: !report.orient.rows.every((row, r) =>
        row.every((value, c) => value === (r === c ? 1 : 0)),
      ),
    },
    fit: {
      scale: report.fit.scale,
      how: report.fit.how,
      heightBefore: report.fit.heightBefore,
    },
    arms: report.arms || null,
    triangles: report.triangles,
    simplified: (report.steps || []).filter((step) => step.kind === "simplify"),
    warnings: warningKinds(report.warnings),
    /* Контур своей модели нарисован при росте `ratio`; ползунок окно масштабирует от опоры `pivot`, пока ответ идёт. */
    preview: {
      custom: { ...preview, ratio: report.height.after },
      stock: entry.frame.silhouette,
      pivot: { x: entry.result.pivot.x, floor: entry.result.pivot.floor },
    },
  };
}

/**
 * @param {object} deps
 * @param {(name: string, payload: object, options?: object) => Promise<any>} deps.run пул тяжёлой работы
 * @param {(id: string, gameRoot: string) => Promise<object>} deps.readFrame `readNpcFrame`
 * @param {() => Promise<string|null>} deps.pickFile окно выбора файла: путь или `null`
 */
export function createOwnModelService({
  run,
  readFrame,
  pickFile,
  readFile = fs.readFile,
  statFile = fs.stat,
  limits = NPC_MODEL_LIMITS,
}) {
  const prepared = new Map();
  const frames = new Map();
  let working = null;

  const frameOf = async (id, gameRoot) => {
    const key = `${gameRoot}|${id}`;
    if (!frames.has(key)) frames.set(key, await readFrame(id, gameRoot));
    return frames.get(key);
  };

  /** Файл → байты: расширение и размер до чтения. */
  async function loadFile(filePath) {
    if (path.extname(filePath).toLowerCase() !== ".glb")
      return failure("NPC_OWN_EXT");
    let size;
    try {
      size = (await statFile(filePath)).size;
    } catch {
      return failure("NPC_OWN_READ");
    }
    if (size > limits.fileBytes) return failure("NPC_OWN_BIG");
    try {
      return { bytes: await readFile(filePath) };
    } catch {
      return failure("NPC_OWN_READ");
    }
  }

  async function build(id, gameRoot, filePath, height, signal) {
    const loaded = await loadFile(filePath);
    if (loaded.code) return loaded;
    let frame;
    try {
      frame = await frameOf(id, gameRoot);
    } catch {
      return failure("NPC_OWN_FRAME");
    }
    const glb = new Uint8Array(
      loaded.bytes.buffer,
      loaded.bytes.byteOffset,
      loaded.bytes.byteLength,
    );
    try {
      const result = await run(
        "npc-custom-prepare",
        { glb, frame: { bones: frame.bones, gender: frame.gender }, height },
        { signal },
      );
      return { result, frame };
    } catch (error) {
      if (error?.name === "AbortError") return { aborted: true };
      return failure(codeOf(error));
    }
  }

  const known = (id) => MODEL_ID.test(String(id || ""));

  return {
    /** Выбрать файл и подготовить его под педа `id`. */
    async choose({ id, gameRoot, height = NPC_HEIGHT.standard } = {}) {
      if (!known(id)) return failure("NPC_OWN_UNKNOWN");
      if (!gameRoot) return failure("NPC_OWN_GAME");
      if (working) return failure("NPC_OWN_BUSY");
      const filePath = await pickFile();
      if (!filePath) return { ok: true, canceled: true };
      const controller = new AbortController();
      working = controller;
      try {
        const built = await build(
          id,
          String(gameRoot),
          filePath,
          height,
          controller.signal,
        );
        if (built.aborted) return { ok: true, canceled: true };
        if (built.code) return built;
        const entry = {
          filePath,
          gameRoot: String(gameRoot),
          fileName: path.basename(filePath),
          ...built,
        };
        prepared.delete(id);
        prepared.set(id, entry);
        while (prepared.size > MAX_PREPARED)
          prepared.delete(prepared.keys().next().value);
        return { ok: true, state: publicState(id, entry) };
      } finally {
        working = null;
      }
    },

    /** Остановить подготовку, которая идёт сейчас. */
    cancel() {
      working?.abort();
      return { ok: true };
    },

    /** Рост готовой модели — без повторного разбора. */
    height({ id, height } = {}) {
      const entry = prepared.get(id);
      if (!entry) return failure("NPC_OWN_NONE");
      retuneHeight(entry.result, height);
      return { ok: true, state: publicState(id, entry) };
    },

    /** Что уже подготовлено для педа (окно открыли заново). */
    state({ id } = {}) {
      const entry = prepared.get(id);
      return {
        ok: true,
        state: entry ? publicState(id, entry) : null,
        busy: Boolean(working),
      };
    },

    /** Забыть модель педа: байты и части уходят из памяти. */
    clear({ id } = {}) {
      prepared.delete(id);
      return { ok: true };
    },

    /** Готовые части для записи в игру (внутреннее). */
    prepared: (id) => prepared.get(id)?.result || null,

    /**
     * Что уходит в сборку заплатки: части трёх уровней и лист цвета. `null` — модели нет или она подготовлена под другую
     * папку игры (скелет педа читали оттуда).
     */
    payload(id, gameRoot) {
      const entry = prepared.get(String(id || ""));
      if (!entry) return null;
      if (
        gameRoot &&
        path.resolve(String(gameRoot)).toLowerCase() !==
          path.resolve(entry.gameRoot).toLowerCase()
      )
        return null;
      const { parts, diffuse } = entry.result;
      return diffuse?.bytes ? { parts, diffuse } : null;
    },

    /** Освободить память (закрытие окна, спячка). */
    dispose() {
      working?.abort();
      prepared.clear();
      frames.clear();
    },
  };
}
