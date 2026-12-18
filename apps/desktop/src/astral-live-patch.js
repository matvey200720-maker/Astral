/*
 * Папка патча как источник словарей (15.12.2026, круг C10, только альфа): общие мелочи для источников наборов
 * Astral ReShade — точки отката (`astral-live-works.js`) и черновики (`astral-live-drafts.js`).
 *
 * Папка патча: `manifest.json` (`ReduxName`, `Actions`) и `payload/` с готовыми файлами. Словари, которые патч записывает
 * в игру, — действия `Replace` с исходным файлом внутри папки; название работы — хвост `ReduxName` после тире у тех
 * семейств, где его пишет редактор по имени проекта (`ptfx-customizer.js`, `kill-effect-customizer.js`,
 * `screen-hits-customizer.js`, `target-hp-customizer.js`). Игру модуль не трогает.
 */

import fs from "node:fs/promises";
import path from "node:path";

export const MANIFEST_FILE = "manifest.json";
const DICTIONARIES = [".ytd", ".ypt", ".yft"];
/* Семейства, где `ReduxName` — «Astral <что> — <имя проекта>»; у остальных после тире идёт описание правок, не имя. */
const NAMED_BY_PROJECT = new Set([
  "ptfx-patches",
  "kill-effect-patches",
  "screen-hit-patches",
  "target-hp-patches",
]);

export const exists = (file) =>
  fs.access(file).then(
    () => true,
    () => false,
  );

export const readJson = async (file) => {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return null;
  }
};

export const clip = (value, limit = 120) =>
  String(value ?? "")
    .trim()
    .slice(0, limit);

/** Манифест патча или `null`: нет файла, не JSON, не объект. */
export async function readManifest(folder) {
  const manifest = await readJson(path.join(folder, MANIFEST_FILE));
  return manifest && typeof manifest === "object" ? manifest : null;
}

/**
 * Файлы словарей, которые патч записывает в игру: `Replace` с исходным файлом внутри папки патча.
 * `dict` — имя файла-цели (так словарь называет указатель). Путь вверх (`..`) и абсолютный не принимается.
 */
export async function manifestFiles(folder, manifest = null) {
  const document = manifest ?? (await readManifest(folder));
  const files = [];
  for (const action of Array.isArray(document?.Actions)
    ? document.Actions
    : []) {
    if (String(action?.Type).toLowerCase() !== "replace") continue;
    const source = String(action?.SourcePath || "");
    const target = String(action?.TargetPath || "");
    const parts = source.split(/[\\/]/);
    if (
      !source ||
      path.isAbsolute(source) ||
      parts.includes("..") ||
      !DICTIONARIES.includes(path.extname(source).toLowerCase())
    )
      continue;
    const full = path.join(folder, ...parts);
    if (!(await exists(full))) continue;
    files.push({ path: full, dict: path.basename(target || source) });
  }
  return files;
}

/**
 * Имя работы из манифеста: хвост `ReduxName` после « — » у семейств, где это имя проекта. Пусто — имени нет
 * (чужое семейство, нет тире, после тире пусто).
 */
export function manifestTitle(manifest, family) {
  if (!NAMED_BY_PROJECT.has(String(family).toLowerCase())) return "";
  const name = String(manifest?.ReduxName || "");
  const cut = name.indexOf(" — ");
  return cut >= 0 ? clip(name.slice(cut + 3)) : "";
}
