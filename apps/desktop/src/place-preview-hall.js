import fs from "node:fs/promises";

/*
 * Зал для предпросмотра мест (WP5, P4, 28.11.2026): интерьер редукса (комната по `.ytyp` автора) и закрытая оболочка маппинга (казино внутри глухого короба). Сцену и позы собирает ТА ЖЕ печь
 * обложек (`part-covers.js: buildHallPlace` — `interiorRoute` / `enclosedShot`, без второй сборки), окно-съёмщик в ней заменён перехватом: из его запроса берём то, что печь отдала бы окну снимков —
 * сцену `hall.bin`, листы и позы `arena.json` (первая из `coverPool` — лучший кадр плана, её глаз и есть глаз живого предпросмотра).
 *
 * Работает в нити (`place-preview-thread.js`): пути файлов, а не байты, читает сама нить. Запрос: `{ files: [{ name, path }], variant: "interior" | "enclosed", name, hint, root, keysDirectory }`.
 * Ответ: `{ scene: ArrayBuffer, sheets: [{ key, bytes: ArrayBuffer }], frame: "hall", pose: { eye, yaw, pitch, fov }, poses: [...] (остальные годные взгляды, лучший первым), gameSheets, ownSheets }`,
 * либо `{ why }` (зал не вышел, причина словами), либо `null` (собрать не из чего).
 */

const exactBuffer = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

/** Файлы части, из которых печь собирает зал: модели, словари, описания и карты, коллизии (`place-preview-models.js: MODEL_FILES`). */
export const HALL_FILES = /\.(ytd|ydr|yft|ydd|ymap|ytyp|ybn)$/i;

const POSE_KEYS = ["eye", "yaw", "pitch", "fov"];
/* Поза плана: только то, что нужно камере (три числа глаза, поворот, наклон, угол обзора). */
const poseOf = (raw) => {
  if (!raw || !Array.isArray(raw.eye) || raw.eye.length !== 3 || !raw.eye.every(Number.isFinite)) return null;
  return Object.fromEntries(POSE_KEYS.map((key) => [key, key === "eye" ? raw.eye.slice() : Number(raw[key]) || 0]));
};

/** Позы из `arena.json` запроса печи: обложка первой, затем готовые кадры галереи; без повторов глаза и поворота. */
export function posesOf(views) {
  const seen = new Set();
  const out = [];
  for (const raw of [...(views?.coverPool || []), ...(views?.frames || [])]) {
    const pose = poseOf(raw);
    if (!pose) continue;
    const key = `${pose.eye.join(",")}|${pose.yaw}|${pose.pitch}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(pose);
  }
  return out;
}

/**
 * `deps.build(job, variant)` — подмена для проверок (по умолчанию `buildHallPlace` печи).
 */
export async function hallPlace({ files = [], variant = "interior", name = "", hint = "", root = "", keysDirectory = "" } = {}, deps = {}) {
  const readable = files.map(({ name: file, path }) => ({ name: String(file || ""), read: () => fs.readFile(path) }));
  const build = deps.build || (await import("./part-covers.js")).buildHallPlace;
  const sheets = root && keysDirectory ? { root, keys: keysDirectory } : null;
  const { request, why } = await build({ files: readable, name: String(name || ""), hint: String(hint || ""), sheets }, variant === "enclosed" ? "enclosed" : "interior");
  if (!request) return why ? { why } : null;
  const parts = request.files || [];
  const arena = parts.find((file) => file.name === "arena.json");
  const hall = parts.find((file) => file.name === "hall.bin");
  if (!arena?.bytes || !hall?.bytes) return { why: "печь не отдала сцену зала" };
  let views = null;
  try {
    views = JSON.parse(Buffer.from(arena.bytes).toString("utf8"));
  } catch {
    return { why: "позы зала не читаются" };
  }
  const poses = posesOf(views);
  if (!poses.length) return { why: "в зале нет годного взгляда изнутри" };
  const kept = parts.filter((file) => file.name !== "arena.json" && file.name !== "hall.bin" && file.bytes?.length);
  return {
    scene: exactBuffer(hall.bytes),
    sheets: kept.map((sheet) => ({ key: sheet.name, bytes: exactBuffer(sheet.bytes) })),
    frame: "hall",
    pose: poses[0],
    poses,
    gameSheets: kept.filter((sheet) => !authorSheet(sheet.name)).length,
    ownSheets: kept.filter((sheet) => authorSheet(sheet.name)).length,
  };
}

/** Лист автора: печь зовёт файлы части `game:p:<файл>/…`, листы игры — `game:<архив>/…`; без `game:` — тоже автора. */
export function authorSheet(name) {
  const key = String(name || "");
  return /^game:p:/.test(key) || !/^game:/.test(key);
}
