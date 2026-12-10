/*
 * Правка листов мода арены каталога в главном процессе (подключение вердикта безопасности 03.12.2026, `packages/install-engine/arena-mod-trust.js`).
 *
 * Из окна приходят только id мода (`project.mod.id`) и сами правки листов (`project.mod.sheets`). Всё остальное главный процесс берёт сам:
 *   • подписанный манифест мода — у каталога по id мода (`auth.downloadGrant`, как `part-author-source.js`), подпись — ключом каталога (`arena-mod-key.js`);
 *   • вид — по подписанному манифесту: мод должен быть ареной (имена его файлов опознаёт `arenaServerOf`, как окно при открытии «Арены»); не арена — отказ;
 *   • «мод этой версии стоит в этой игре» — по состоянию установок (`arenaModStands`); имён состояние не даёт.
 * Метку доверия, ключ, имена файлов и контейнер окно не передаёт и не может передать. Проверка доверия грузится по вызову (`loadArenaModTrust`), в стартовый граф не входит.
 */

import path from "node:path";
import { loadArenaModTrust } from "@modovik/install-engine";
import fs from "node:fs/promises";
import { writePackageFiles } from "./package-files.js";
import { isArenaModOverlayId, standingOverlayItems } from "./arena-mod-standing.js";

export { isArenaModOverlayId, standingOverlayItems };

/*
 * Подписанный манифест мода хранится рядом с работой (`layer-works/<игра>/arenas-mod.json`): пересборка арены с листами мода берёт его оттуда, сеть нужна, только если локального нет.
 * Хранимое доверия не даёт: подпись проверяется ключом каталога при КАЖДОМ использовании (`resolve`), а размер — потолком в `assertSignedMod`.
 */
const signedFile = (stateDir, targetId) => (/^[A-Za-z0-9_-]{1,96}$/.test(String(targetId)) ? path.join(stateDir, "layer-works", String(targetId), "arenas-mod.json") : null);

export async function rememberSignedMod({ stateDir, targetId, modId, base }) {
  const file = signedFile(stateDir, targetId);
  if (!file) return false;
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify({ schema: 1, modId, base }), "utf8");
  return true;
}

const SIGNED_FILE_LIMIT = 2 * 1024 * 1024 + 64 * 1024;

/** `{ modId, base }` или `null`. */
export async function readSignedMod({ stateDir, targetId }) {
  const file = signedFile(stateDir, targetId);
  if (!file) return null;
  try {
    /* Потолок до разбора: манифест мода — до 2 МиБ (`ARENA_MOD_MAX_MANIFEST_BYTES`), оболочка файла с запасом. */
    if ((await fs.stat(file)).size > SIGNED_FILE_LIMIT) return null;
    const stored = JSON.parse(await fs.readFile(file, "utf8"));
    return stored?.schema === 1 && typeof stored.modId === "string" && stored.base && typeof stored.base === "object" ? { modId: stored.modId, base: stored.base } : null;
  } catch {
    return null;
  }
}

export async function forgetSignedMod({ stateDir, targetId }) {
  const file = signedFile(stateDir, targetId);
  if (file) await fs.rm(file, { force: true }).catch(() => {});
}

/** Ограничение продукта: правка мода — только из мастерской арены (набор `arenas`), и только если у работы есть правки листов мода. */
export const arenaModWanted = (setId, project) => setId === "arenas" && Boolean(project?.mod) && Object.keys(project.mod.sheets || {}).length > 0;

/** Источник подписанного манифеста мода: `grant(modId)` — выдача ссылки каталога (`{ manifest, … }`). Без `grant` каталога нет — отказ `ARENA_MOD_CATALOG`. */
export function createArenaModSource({ grant = null, keySource = null } = {}) {
  return Object.freeze({
    /**
     * Подписанный манифест мода `modId`, проверенный ключом каталога: `{ base, records, container }`. Отказ — исключение с кодом `ARENA_MOD_*`
     * (нет каталога, манифест больше потолка, не подписан, подпись не сошлась, id не тот, не арена, нет подходящих файлов).
     * `local` — `{ modId, base }`, сохранённый рядом с работой (`readSignedMod`): пересборка берёт его, сети не нужно; подпись всё равно проверяется.
     * Ключ каталога ставится при первом обращении и ждётся здесь же (`arena-mod-key.js`); не прочитался — `ARENA_MOD_SIGNATURE`, следующее обращение пробует заново.
     */
    async resolve(modId, { local = null } = {}) {
      const trust = await loadArenaModTrust();
      const R = trust.ARENA_MOD_REFUSALS;
      if (typeof keySource === "function") {
        const { armArenaModKey } = await import("./arena-mod-key.js");
        await armArenaModKey(keySource).catch(() => {
          throw trust.arenaModRefusal(R.SIGNATURE);
        });
      }
      let base = local?.modId === String(modId) ? local.base : null;
      if (!base) {
        if (typeof grant !== "function") throw trust.arenaModRefusal(R.CATALOG);
        let answer;
        try {
          answer = await grant(String(modId || ""));
        } catch {
          throw trust.arenaModRefusal(R.CATALOG);
        }
        base = answer?.manifest;
      }
      if (!base || typeof base !== "object") throw trust.arenaModRefusal(R.CATALOG);
      /* Потолок размера, подпись, id и версия — внутри `assertSignedMod` (ключ — `setArenaModCatalogKey` главного процесса при старте). */
      trust.assertSignedMod(base, { modId: String(modId), modVersion: String(base.version ?? "") });
      const parsed = trust.arenaModRecordsOf(base);
      const { arenaServerOf } = await import("@modovik/rpf-inspector/place-fingerprints");
      const names = (Array.isArray(base.files) ? base.files : []).map((file) => String(file?.entry || file?.target || "").split("/").pop());
      if (!arenaServerOf(names)) throw trust.arenaModRefusal(R.NOT_ARENA);
      return { base, records: parsed.records, container: parsed.container };
    },
  });
}

/** `over` (`modFilesUnder`) с записью подписанного манифеста у файлов этого мода: по ней сборка сверяет исходный лист (`recolor-arena-mod.js`). Чужие файлы не трогаются. */
export function withSignedRecords(over, modId, signed) {
  const out = new Map();
  for (const [name, item] of over || []) {
    const record = item?.owner === modId ? signed.records.get(name) : null;
    out.set(name, record ? { ...item, signed: { size: record.size, sha256: record.sha256 } } : item);
  }
  return out;
}

/**
 * Манифест правки (только здесь, через `buildArenaModOverlayManifest`) и папка пакета с файлами. `files` — `[{ name, bytes }]` из сборки; `state` — разбор установок для проверки
 * «мод этой версии стоит». Ответ — `{ manifest, packageRoot, modId, modVersion }`.
 */
export async function assembleArenaModOverlay({ modId, signed, files, state, targetId, stateDir }) {
  const trust = await loadArenaModTrust();
  const modVersion = String(signed.base.version);
  const manifest = trust.buildArenaModOverlayManifest({
    base: signed.base,
    modId,
    modVersion,
    files,
    installedOk: trust.arenaModStands(state, targetId, modId, modVersion),
  });
  const packageRoot = path.join(stateDir, "recolor", "arenas-mod", "packages", manifest.arenaMod.sourceDigest.slice("sha256:".length, "sha256:".length + 16));
  const byName = new Map(files.map((file) => [String(file.name).toLowerCase(), file.bytes]));
  await writePackageFiles(
    manifest.files.map((file) => ({ target: path.join(packageRoot, file.source), bytes: byName.get(file.source.slice("payload/".length)), sha256: file.sha256 })),
  );
  return { manifest, packageRoot, modId, modVersion, base: signed.base };
}
