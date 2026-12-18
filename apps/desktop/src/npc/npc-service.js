/*
 * NPC в игре (13.12.2026): план, «Применить» и «Убрать из игры».
 *
 * Сборку заплаток (чтение игры, перекраска, прозрачность, подмена модели, закрепление вариации) делает поток чтения игры
 * (`npc-package.js`): главный процесс игру не читает. Здесь — то, что нельзя отдать потоку: подтверждённая папка игры,
 * предохранитель «игра закрыта», проверка сборки игры и места на диске, сама запись одним вызовом движка
 * (`install-rpf-patch`: точка отката, перепроверка записанного) и запись состояния (`npc-state.js`).
 *
 * Заплатка — целый вложенный архив пака педа (у парковщика 310 МБ), он едет в `update.rpf` целиком: поэтому перед записью:
 *   • сборка игры при «Применить» та же, что при плане (иначе читали одну игру, а пишем в другую);
 *   • по цели в `update.rpf` лежит только наша заплатка или ничего: чужую (обновление игры принесло свою) не затираем;
 *   • на диске есть место на заплатки, точку отката и запас.
 * Снимается заплатка удалением записи из `update.rpf`: до нас её там не было.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { discoverGames } from "@modovik/game-discovery";
import { provisionArchiveSupport } from "../loader-provisioner.js";
import { callNativeEngine } from "../native-engine.js";
import { installOverlays } from "./npc-nested.js";
import { normalizeProject } from "./npc-project.js";
import { readInstalled, writeInstalled } from "./npc-state.js";

const PLAN_TTL_MS = 10 * 60 * 1000;
const MAX_PLANS = 4;
/* Запас на диске сверх заплаток и точки отката (копия `update.rpf` у человека бывает в гигабайты). */
const DISK_MARGIN_BYTES = 1024 * 1024 * 1024;
const GAME_EXECUTABLES = Object.freeze(["GTA5.exe"]);

const refusal = (code, message) => Object.assign(new Error(message), { code });

/** Отпечаток исполняемого файла игры: `{ exe, size, mtimeMs }`; `null` — файла нет. Меняется с каждым обновлением игры. */
export async function gameBuildOf(gameRoot) {
  for (const exe of GAME_EXECUTABLES) {
    const stat = await fs.stat(path.join(gameRoot, exe)).catch(() => null);
    if (stat?.isFile())
      return { exe, size: stat.size, mtimeMs: Math.trunc(stat.mtimeMs) };
  }
  return null;
}

const sameBuild = (left, right) =>
  Boolean(left) &&
  Boolean(right) &&
  left.exe === right.exe &&
  left.size === right.size &&
  left.mtimeMs === right.mtimeMs;

const defaultTools = () => ({
  discover: discoverGames,
  native: (name, args, context) => callNativeEngine(name, args, context),
  support: (stateDir) => provisionArchiveSupport({ stateDir }),
  gameBuild: gameBuildOf,
  freeBytes: async (folder) => {
    const stat = await fs.statfs(folder);
    return Number(stat.bavail) * Number(stat.bsize);
  },
});

/* Запись идёт только в копию игры, которую подтвердил поиск Astral. */
async function confirmedGame(gameRoot, discover) {
  const games = await discover();
  const game = (games || []).find(
    (item) =>
      item?.path &&
      path.resolve(item.path).toLowerCase() === gameRoot.toLowerCase(),
  );
  if (!game)
    throw refusal("NPC_GAME", "Папка GTA V Legacy не подтверждена Astral.");
  if (String(game.edition || "Legacy").toLowerCase() !== "legacy")
    throw refusal("NPC_EDITION", "NPC ставятся только в GTA V Legacy.");
  /* План по архиву, который лаунчер сейчас переписывает, — шум, а запись в него — порча. */
  if (game.launcherState?.busy)
    throw refusal(
      "NPC_BUSY",
      "Лаунчер обновляет или проверяет GTA V. Дождитесь завершения операции.",
    );
  return game;
}

async function sha256File(file) {
  const hash = createHash("sha256");
  const handle = await fs.open(file);
  try {
    for await (const chunk of handle.createReadStream()) hash.update(chunk);
  } finally {
    await handle.close().catch(() => {});
  }
  return hash.digest("hex");
}

/**
 * Чья заплатка лежит по цели: `none` (пусто), `ours` (запись состояния, размер совпал), `foreign` (иначе). Размер записи
 * приходит из сборки (`present`/`presentBytes`) — читать архив ещё раз незачем.
 */
export function ownerOf(output, record) {
  if (!output.present) return "none";
  return record && record.bytes === output.presentBytes ? "ours" : "foreign";
}

/** Педы, чьи правки лежат в заплатке: у общей заплатки архива (`ids`) их несколько, у прежней записи — один (`id`). */
export const idsOf = (output) =>
  Array.isArray(output.ids) && output.ids.length ? output.ids : [output.id];

/**
 * Чья заплатка по цели вывода. Одна цель — один вложенный архив на многих педов (17.12.2026), поэтому «наша» — если запись
 * ЛЮБОГО педа с этой целью совпала по размеру с тем, что лежит в `update.rpf`: так заплатка не становится «чужой»,
 * когда из неё вынули одного педа и добавили другого.
 */
export function ownerOfTarget(output, records) {
  if (!output.present) return "none";
  const ours = Object.values(records).some(
    (record) =>
      record?.target === output.target && record.bytes === output.presentBytes,
  );
  return ours ? "ours" : "foreign";
}

export function createNpcService({
  stateDir,
  build,
  tools: overrides = {},
  onProgress = null,
  clock = Date.now,
}) {
  const tools = { ...defaultTools(), ...overrides };
  const plans = new Map();
  const prune = () => {
    const now = clock();
    for (const [id, plan] of plans) if (plan.expiresAt <= now) plans.delete(id);
    while (plans.size > MAX_PLANS) plans.delete(plans.keys().next().value);
  };

  /** План: собрать заплатки и сказать, что сделает «Применить». */
  async function plan(input) {
    const gameRoot = path.resolve(String(input?.gameRoot || ""));
    await confirmedGame(gameRoot, tools.discover);
    const records = await readInstalled(stateDir, gameRoot);
    const options = normalizeProject(input?.project);
    const hasChanges = Object.keys(options).length > 0;
    const gameBuild = await tools.gameBuild(gameRoot);
    if (!gameBuild)
      throw refusal(
        "NPC_BUILD",
        "В папке игры нет GTA5.exe: сборку игры определить нечем.",
      );
    const built = hasChanges
      ? await build({ gameRoot, project: { models: options } })
      : { buildId: "", root: "", outputs: [] };
    const outputs = built.outputs;
    for (const output of outputs) {
      if (ownerOfTarget(output, records) === "foreign") {
        await fs
          .rm(built.root, { recursive: true, force: true })
          .catch(() => {});
        throw refusal(
          "NPC_FOREIGN",
          "В update.rpf по этому месту уже лежит чужая заплатка (скорее всего, её принесло обновление игры). Редактор NPC её не затрёт: проверьте файлы игры и повторите.",
        );
      }
    }
    const ids = new Set(outputs.flatMap(idsOf));
    const removes = Object.keys(records).filter((id) => !ids.has(id));
    const unchanged =
      !removes.length &&
      outputs.every((output) =>
        idsOf(output).every((id) => records[id]?.sha256 === output.sha256),
      );
    prune();
    const planId = randomUUID();
    plans.set(planId, {
      built,
      gameRoot,
      gameBuild,
      removes,
      options,
      expiresAt: clock() + PLAN_TTL_MS,
    });
    return {
      planId,
      status: unchanged ? "unchanged" : "install",
      files: outputs.map((output) => ({
        id: output.id,
        ids: idsOf(output),
        target: output.target,
        bytes: output.bytes,
        replaces: ownerOfTarget(output, records) === "ours",
        edits: output.edits,
      })),
      removes,
      totalBytes: outputs.reduce((sum, output) => sum + output.bytes, 0),
      gameBuild,
      archive: "update/update.rpf",
      restartRequired: true,
    };
  }

  async function assertRoom(gameRoot, totalBytes) {
    const update = await fs
      .stat(path.join(gameRoot, "update", "update.rpf"))
      .catch(() => null);
    const need = totalBytes + (update?.size ?? 0) + DISK_MARGIN_BYTES;
    const free = await tools.freeBytes(gameRoot).catch(() => null);
    if (free !== null && free < need)
      throw refusal(
        "NPC_SPACE",
        `На диске игры мало места: нужно около ${Math.ceil(need / 1048576)} МБ, свободно ${Math.floor(free / 1048576)} МБ.`,
      );
  }

  /** «Применить» по плану. Остальные записи `update.rpf` и чужие работы мастерской не трогаются. */
  async function apply(input, { assertRuntimeSafety } = {}) {
    const gameRoot = path.resolve(String(input?.gameRoot || ""));
    const planId = String(input?.planId || "");
    const planned = plans.get(planId);
    plans.delete(planId);
    if (!planned || planned.gameRoot.toLowerCase() !== gameRoot.toLowerCase())
      throw refusal(
        "NPC_PLAN",
        "План NPC устарел — нажмите «Применить» ещё раз.",
      );
    await confirmedGame(gameRoot, tools.discover);
    await assertRuntimeSafety?.(gameRoot);
    /* Сборка игры: между планом и записью игру могли обновить — тогда заплатки собраны из прежних файлов. */
    const current = await tools.gameBuild(gameRoot);
    if (!sameBuild(current, planned.gameBuild)) {
      await fs
        .rm(planned.built.root, { recursive: true, force: true })
        .catch(() => {});
      throw refusal(
        "NPC_BUILD_CHANGED",
        "Игра обновилась после того, как заплатки были собраны. Нажмите «Применить» ещё раз: заплатки соберутся из новых файлов.",
      );
    }
    const records = await readInstalled(stateDir, gameRoot);
    if (planned.built.outputs.length === 0 && planned.removes.length === 0)
      return { status: "unchanged", files: [], removed: [], gameRoot };
    /* Каждый файл заплатки цел: между сборкой и записью папку мог тронуть облачный диск или антивирус. */
    for (const output of planned.built.outputs) {
      const actual = await sha256File(output.file).catch(() => null);
      if (actual !== output.sha256)
        throw refusal(
          "NPC_PAYLOAD",
          `Файл заплатки ${output.id} изменился после сборки — нажмите «Применить» ещё раз.`,
        );
    }
    await assertRoom(
      gameRoot,
      planned.built.outputs.reduce((sum, output) => sum + output.bytes, 0),
    );
    const support = await tools.support(stateDir);
    const work = path.join(stateDir, "npc", "work", randomUUID());
    await fs.mkdir(work, { recursive: true });
    try {
      onProgress?.({ step: "write" });
      /* Цель, которую пишет этот же «Применить», не снимается: её заплатка уже несёт нужные правки. */
      const written = new Set(
        planned.built.outputs.map((output) => output.target.toLowerCase()),
      );
      const removalTargets = [
        ...new Set(
          planned.removes.map((id) => records[id]?.target).filter(Boolean),
        ),
      ].filter((target) => !written.has(String(target).toLowerCase()));
      const installed = await installOverlays({
        native: (name, args) => tools.native(name, args, {}),
        work,
        gameRoot,
        keysDirectory: support.directory,
        overlays: planned.built.outputs.map((output) => ({
          target: output.target,
          file: output.file,
          sha256: output.sha256,
          size: output.bytes,
        })),
        existingTargets: new Set(
          planned.built.outputs
            .filter((output) => ownerOfTarget(output, records) === "ours")
            .map((output) => output.target.toLowerCase()),
        ),
        removals: removalTargets,
        title: "Astral NPC",
      });
      const point = installed?.id || installed?.restorePointId || null;
      const next = { ...records };
      for (const id of planned.removes) delete next[id];
      const at = new Date(clock()).toISOString();
      for (const output of planned.built.outputs)
        for (const id of idsOf(output))
          next[id] = {
            target: output.target,
            bytes: output.bytes,
            sha256: output.sha256,
            options: output.options ?? planned.options?.[id] ?? null,
            restorePointId: point,
            build: planned.gameBuild,
            installedAt: at,
          };
      await writeInstalled(stateDir, gameRoot, next);
      return {
        status: "installed",
        files: planned.built.outputs.map((output) => ({
          id: output.id,
          ids: idsOf(output),
          bytes: output.bytes,
        })),
        removed: planned.removes,
        restorePointId: point,
        gameBuild: planned.gameBuild,
        gameRoot,
        installedAt: at,
        restartRequired: true,
      };
    } finally {
      await fs.rm(work, { recursive: true, force: true }).catch(() => {});
      await fs
        .rm(planned.built.root, { recursive: true, force: true })
        .catch(() => {});
    }
  }

  /** «Убрать из игры»: удаляет наши заплатки (все или перечисленных педов) из `update.rpf`. */
  async function remove(input, { assertRuntimeSafety, probe } = {}) {
    const gameRoot = path.resolve(String(input?.gameRoot || ""));
    await confirmedGame(gameRoot, tools.discover);
    await assertRuntimeSafety?.(gameRoot);
    const records = await readInstalled(stateDir, gameRoot);
    const asked = Array.isArray(input?.ids)
      ? input.ids.map(String)
      : Object.keys(records);
    /* Заплатка — целый архив на всех его педов: убрать одного значит убрать заплатку, а с ней и правки остальных. */
    const targets = new Set(
      asked.filter((id) => records[id]).map((id) => records[id].target),
    );
    const ids = Object.keys(records).filter((id) =>
      targets.has(records[id].target),
    );
    if (!ids.length) return { status: "unchanged", removed: [], gameRoot };
    /* Что лежит по целям сейчас: наша заплатка удаляется, чужую и отсутствующую запись не трогаем. */
    const sizes =
      (await probe?.(
        gameRoot,
        ids.map((id) => records[id].target),
      )) ?? {};
    const toDelete = [];
    const skipped = [];
    for (const id of ids) {
      const size = sizes[records[id].target];
      if (size === null || size === undefined) continue;
      if (size === records[id].bytes) toDelete.push(id);
      else skipped.push(id);
    }
    let point = null;
    if (toDelete.length) {
      const support = await tools.support(stateDir);
      const work = path.join(stateDir, "npc", "work", randomUUID());
      await fs.mkdir(work, { recursive: true });
      try {
        onProgress?.({ step: "write" });
        const answer = await installOverlays({
          native: (name, args) => tools.native(name, args, {}),
          work,
          gameRoot,
          keysDirectory: support.directory,
          removals: [...new Set(toDelete.map((id) => records[id].target))],
          title: "Astral NPC: убрать",
        });
        point = answer?.id || answer?.restorePointId || null;
      } finally {
        await fs.rm(work, { recursive: true, force: true }).catch(() => {});
      }
    }
    const next = { ...records };
    const removed = ids.filter((id) => !skipped.includes(id));
    for (const id of removed) delete next[id];
    await writeInstalled(stateDir, gameRoot, next);
    return {
      status: "removed",
      removed,
      skipped,
      restorePointId: point,
      gameRoot,
    };
  }

  return Object.freeze({ plan, apply, remove });
}
