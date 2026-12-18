/*
 * Файлы «Astral ReShade» в поставке (15.12.2026, только альфа): дополнение
 * `astral.addon64`, его правила `astral-rules.json` (с 16.12) и два шрифта
 * панели лежат в `resources/astral-reshade`
 * обычными файлами, рядом — опись `astral-reshade.json` (версия, имя, размер и
 * SHA-256 каждого файла; собирает `scripts/pack-astral-reshade.mjs`). Файлы
 * маленькие, склада ASP1, как у DLSS 5, не нужно. Установщик ReShade берёт их
 * отсюда через `tools.astralFiles` и кладёт рядом с ReShade
 * (`reshade-installer.js`); перед копированием размер и сумма сверяются с
 * описью — битый или подменённый файл в игру не едет.
 */

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RESHADE_ASTRAL_FILE_NAMES } from "@modovik/optimizer/astral-reshade-data.js";

export const ASTRAL_PACK_NAME = "astral-reshade";
/* Файлы поставки — мегабайты, целиком в память можно: отдельный потоковый хеш (`sha256File` установщика) тянул бы за собой его граф. */
const sha256Of = async (file) =>
  createHash("sha256")
    .update(await fs.readFile(file))
    .digest("hex");
const dirname = path.dirname(fileURLToPath(import.meta.url));
const exists = (file) =>
  fs.stat(file).then(
    () => true,
    () => false,
  );

export const ASTRAL_PACK_MISSING =
  "Файлов Astral ReShade нет рядом с приложением — переустановите Astral.";

/* Папка поставки: слово среды для проверок, `resources` собранного приложения, `resources` рабочей копии. */
export async function astralPackRoot(env = process.env) {
  const candidates = [
    env.ASTRAL_RESHADE_RESOURCES,
    process.resourcesPath && path.join(process.resourcesPath, ASTRAL_PACK_NAME),
    path.resolve(dirname, "../../../resources", ASTRAL_PACK_NAME),
  ].filter(Boolean);
  for (const candidate of candidates)
    if (await exists(path.join(candidate, `${ASTRAL_PACK_NAME}.json`)))
      return candidate;
  return "";
}

/** Опись поставки: `{ root, version, files: [{ name, size, sha256 }] }`; нет описи или в ней не все файлы — `null`. */
export async function readAstralPackManifest(env = process.env) {
  const root = await astralPackRoot(env);
  if (!root) return null;
  try {
    const manifest = JSON.parse(
      await fs.readFile(path.join(root, `${ASTRAL_PACK_NAME}.json`), "utf8"),
    );
    const files = RESHADE_ASTRAL_FILE_NAMES.map((name) =>
      Array.isArray(manifest?.files)
        ? manifest.files.find((item) => item?.name === name)
        : null,
    );
    if (
      files.some(
        (item) =>
          !item ||
          !/^[0-9a-f]{64}$/.test(String(item.sha256)) ||
          !(Number(item.size) > 0),
      )
    )
      return null;
    return {
      root,
      version: String(manifest.version ?? ""),
      files: files.map(({ name, size, sha256 }) => ({
        name,
        size: Number(size),
        sha256,
      })),
    };
  } catch {
    return null;
  }
}

/** Что можно подключить: `{ available, version }` — окну. Файлы на месте и нужного размера; суммы сверяет `astralPackFiles`. */
export async function astralPackStatus(env = process.env) {
  const pack = await readAstralPackManifest(env);
  if (!pack) return { available: false, version: "" };
  for (const item of pack.files) {
    const stat = await fs
      .stat(path.join(pack.root, item.name))
      .catch(() => null);
    if (!stat?.isFile() || stat.size !== item.size)
      return { available: false, version: pack.version };
  }
  return { available: true, version: pack.version };
}

/**
 * Файлы для установки: `{ version, files: [{ path, source }] }`, суммы сверены. Нет поставки или файл не тот —
 * ошибка словами, до первой записи в игру.
 */
export async function astralPackFiles(env = process.env) {
  const pack = await readAstralPackManifest(env);
  if (!pack) throw new Error(ASTRAL_PACK_MISSING);
  const files = [];
  for (const item of pack.files) {
    const source = path.join(pack.root, item.name);
    const stat = await fs.stat(source).catch(() => null);
    if (!stat?.isFile()) throw new Error(ASTRAL_PACK_MISSING);
    if (stat.size !== item.size || (await sha256Of(source)) !== item.sha256)
      throw new Error(
        `Файл Astral ReShade в поставке повреждён (${item.name}) — переустановите Astral.`,
      );
    files.push({ path: item.name, source });
  }
  return { version: pack.version, files };
}
