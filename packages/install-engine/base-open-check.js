/*
 * Основа, которую не открывает помощник RPF (журналы игрока 1.0.40 и 1.0.41, GTA 5 RP).
 *
 * Чужой `update.rpf` Rust-движок читает и пересобирает, а помощник — нет («no game key decrypts its table of contents»).
 * Подготовка проходила (метку слоя пишет движок), а каждая установка с новым вложенным контейнером шла к помощнику и падала.
 * Теперь подготовка один раз на основу спрашивает помощника. Не открыл, а движок открыл — основой становится архив, переписанный
 * движком. Не открыл никто — отказ сразу, словами для человека; технический текст — в конце сообщения и в журнале.
 *
 * Пересобранное — только для сборки (`base`, `compositionBase`). `original` и `clean` остаются файлом человека байт в байт: его возвращает
 * «Вернуть GTA V без модов», по нему узнаётся игра «до Astral». Цена — ещё одна копия размером с update.rpf, пока основа такая.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fingerprintSha256 } from "./file-fingerprint.js";
import { copyBaseline } from "./storage-state.js";

const TARGET = "update/update.rpf";

/** Отказ помощника открыть архив (`OpenArchive` в `tools/rpf-helper/Program.cs`); остальные отказы на основу не указывают. */
export const HELPER_CANNOT_OPEN = /Archive [^\s:]+ cannot be opened:/i;
export const FOREIGN_BASE_REFUSAL = "ASTRAL_FOREIGN_BASE";

const aborted = (error, signal) =>
  signal?.aborted || error?.name === "AbortError";
const textOf = (error) => String(error?.message || error);
/* Кончилось место — это не «чужой файл»: отказ идёт наружу как есть, со словами про диск (`disk-space.js`). */
const noSpace = (error) =>
  error?.code === "ASTRAL_INSUFFICIENT_SPACE" || error?.code === "ENOSPC";
const probeRequest = ({ archivePath, gameRoot, edition, signal }) => ({
  archivePath,
  archiveTarget: TARGET,
  gameRoot,
  edition,
  operations: [],
  signal,
});

/** Отказ подготовки словами: окно узнаёт его по коду (`installFailure.js`, семейство `foreign-base`). */
export function foreignBaseRefusal(reason) {
  const error = new Error(
    `${FOREIGN_BASE_REFUSAL}: файл игры update.rpf заменён другой сборкой, и Astral не может его открыть. ` +
      `Сбросьте GTA до стандартной (Настройки → Игра) и не возвращайте свой update.rpf. (${reason})`,
  );
  error.code = FOREIGN_BASE_REFUSAL;
  return error;
}

/**
 * Кто открывает архив: `ok` — помощник; `engine` — только движок; `none` — никто; `unknown` — спросить нечем или отказ не про архив.
 */
export async function archiveReaders(
  context,
  { helperProbe, engineProbe } = {},
) {
  if (typeof helperProbe !== "function") return { readers: "unknown" };
  const request = probeRequest(context);
  try {
    await helperProbe(request);
    return { readers: "ok" };
  } catch (error) {
    if (aborted(error, context.signal)) throw error;
    const reason = textOf(error);
    if (!HELPER_CANNOT_OPEN.test(reason) || typeof engineProbe !== "function")
      return { readers: "unknown" };
    try {
      await engineProbe(request);
      return { readers: "engine", reason };
    } catch (engineError) {
      if (aborted(engineError, context.signal)) throw engineError;
      return { readers: "none", reason };
    }
  }
}

/** Подготовка споткнулась о чтение архива: не открывает никто — отказ словами, иначе — прежняя ошибка. */
export async function refuseIfUnreadable(error, context, probes) {
  if (!aborted(error, context.signal)) {
    const { readers, reason } = await archiveReaders(context, probes);
    if (readers === "none") throw foreignBaseRefusal(reason);
  }
  throw error;
}

/**
 * Основа, переписанная движком: те же записи и метка слоя, оглавление — под ключ нового размера, поэтому помощник её открывает.
 * Прежний файл основы не трогается; ссылки на него сменяются, и копию из `update-rebases` заберёт обычная уборка. `dead` — мёртвое место прежней основы (признак чужой сборки, `foreign-base.js`).
 */
export async function rebuildBaseByEngine({
  target,
  resource,
  directory,
  root,
  edition,
  marker,
  compose,
  helperProbe,
  reason,
  signal,
}) {
  const base = resource.compositionBase;
  const stage = path.join(directory, `${randomUUID()}.stage.rpf`);
  const staging = path.join(directory, `.astral-compose-${randomUUID()}`);
  try {
    await fs.mkdir(staging, { recursive: true });
    const composed = await compose({
      baseArchive: base.path,
      outputArchive: stage,
      stagingDirectory: staging,
      archiveTarget: TARGET,
      edition,
      gameRoot: root,
      operations: [
        {
          entry: marker.entry,
          action: "upsert",
          source: marker.path,
          sha256: marker.sha256,
        },
      ],
      allowDeletes: false,
      writer: "engine",
      signal,
    });
    /* Пересобранное тоже проверяет помощник: не открыл — в основу не берём. */
    await helperProbe(
      probeRequest({ archivePath: stage, gameRoot: root, edition, signal }),
    );
    const sha256 = await fingerprintSha256(stage);
    const output = path.join(directory, `${sha256}.rpf`);
    await fs.rename(stage, output);
    const baseline = {
      ...copyBaseline(base),
      path: output,
      sha256,
      verified: true,
      liveSha256: base.liveSha256 || base.sha256,
      rewritten: true,
    };
    resource.base = baseline;
    resource.compositionBase = baseline;
    if (target.archives?.[TARGET]) delete target.archives[TARGET].lastBuilt;
    const dead = composed?.deadBytesBefore;
    return {
      sha256,
      compose: Number.isFinite(dead) ? { deadBytesBefore: dead } : null,
    };
  } catch (error) {
    if (aborted(error, signal) || noSpace(error)) throw error;
    throw foreignBaseRefusal(
      `${reason}; пересобрать движком не вышло: ${textOf(error)}`,
    );
  } finally {
    await fs.rm(stage, { force: true }).catch(() => {});
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}
