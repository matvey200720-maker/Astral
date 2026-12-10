/*
 * «Интерьеры серверов» — откуда главный процесс берёт файлы интерьера (27.11.2026, только alpha и dev).
 *
 * Источник выбирается ОДНОЙ СТРОКОЙ — `SERVER_INTERIORS_SOURCE`:
 *   "disk"   — при разработке: готовое зеркало на ПК (`C:/work/server-interiors-dev/<проект>/<пак>/`, файлы набора россыпью;
 *              читает его `store.js` как обычную папку, `kind: "folder"`). Сети нет, аккаунт не нужен;
 *   "server" — боевой путь: набор интерьера по аккаунту (`POST /api/v1/beta/server-interiors/grant` → билет → `files?ticket=…`,
 *              tar с проверкой sha256), раскладка потом такая же, как у зеркала. Отдаёт только edge, только аккаунтам alpha и dev.
 * Для проверки без правки файла: переменная среды `ASTRAL_SERVER_INTERIORS_SOURCE=disk|server` (только не в боевой сборке — её не
 * читают, если стоит `app.isPackaged`; проверку делает вызывающий код).
 */

export const SERVER_INTERIORS_SOURCE = "server";

export const SERVER_INTERIORS_DEV_ROOT = "C:/work/server-interiors-dev";
export const SERVER_INTERIORS_GRANT_PATH =
  "/api/v1/beta/server-interiors/grant";
export const SERVER_INTERIOR_PROJECT_IDS = Object.freeze([
  "majestic",
  "gta5rp",
  "novarp",
]);
const PACK = /^[a-z0-9][a-z0-9_]{0,63}$/;

/** Выбранный источник: `"disk"` или `"server"`; незнакомое значение среды — как строка в файле. */
export function serverInteriorsSource(env = {}) {
  const asked = String(env.ASTRAL_SERVER_INTERIORS_SOURCE || "").toLowerCase();
  return asked === "disk" || asked === "server"
    ? asked
    : SERVER_INTERIORS_SOURCE;
}

/** Папка пака в зеркале на ПК или `null`, если проект или пак названы не так, как в реестре. */
export function serverInteriorDiskFolder(
  project,
  pack,
  root = SERVER_INTERIORS_DEV_ROOT,
) {
  if (
    !SERVER_INTERIOR_PROJECT_IDS.includes(project) ||
    !PACK.test(String(pack || ""))
  )
    return null;
  return `${String(root).replace(/[\\/]+$/, "")}/${project}/${pack}`;
}
