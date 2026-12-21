/*
 * Вес вызова «подготовить пакет набора» до главного процесса (20.12.2026, игрок 1.0.44, «UZI PURPLE V2 Arena»:
 * «Astral:workshop-plan-recolor payload exceeds the 64 MB IPC limit», работа три раза не встала, а в журнале —
 * `[unknown]` и английская фраза).
 *
 * Вызов идёт одним JSON-аргументом (`packages/contracts/src/ipc.cjs`, `WORKSHOP_PLAN_RECOLOR`: 64 МБ), и главную часть
 * веса несут картинки человека в base64. Предел транспорта сверху оставлен как есть: каждую картинку главный процесс
 * сам проверяет (файл до 8 МБ), а память окна и главного процесса не растёт от того, что потолок поднят. Вместо этого:
 * одинаковые картинки уходят один раз (`arena-images.js`), а работа, что и так не влезает, отказывает ДО вызова
 * словами игрока (`installFailure.js`, семейство `work-too-heavy`), а не обрезается транспортом.
 */

/** Потолок канала `WORKSHOP_PLAN_RECOLOR` (`ipc.cjs`); тест держит число равным контракту. */
export const RECOLOR_PAYLOAD_LIMIT = 64 * 1024 * 1024;

/** Запас на ключи JSON, проект и строку записи: сам JSON вокруг картинок — килобайты. */
const RECOLOR_PAYLOAD_MARGIN = 256 * 1024;

/** Метка отказа: по ней окно узнаёт семейство `work-too-heavy` (`installFailure.js`). */
export const RECOLOR_PAYLOAD_HEAVY_MARK = "ASTRAL_RECOLOR_PAYLOAD_TOO_HEAVY";

/** Сумма длин строк `data` во всех вложенных записях `{ data }` (картинки, сетки, шрифт) — столько уйдёт base64. */
export function imagesPayloadBytes(images, depth = 0) {
  if (!images || typeof images !== "object" || depth > 4) return 0;
  let bytes = 0;
  for (const value of Object.values(images)) {
    if (typeof value === "string") continue;
    if (value && typeof value === "object" && typeof value.data === "string")
      bytes += value.data.length;
    else bytes += imagesPayloadBytes(value, depth + 1);
  }
  return bytes;
}

/** Сколько байт уйдёт в вызов: картинки, проект и строка записи; остальное в запасе. */
export function recolorPayloadBytes({
  project = null,
  state = "",
  images = null,
} = {}) {
  return (
    imagesPayloadBytes(images) +
    JSON.stringify(project ?? {}).length +
    String(state || "").length
  );
}

/** Отказ до вызова: работа тяжелее потолка канала. Влезает — ничего не делает. */
export function assertRecolorPayloadFits(input, limit = RECOLOR_PAYLOAD_LIMIT) {
  const bytes = recolorPayloadBytes(input);
  if (bytes + RECOLOR_PAYLOAD_MARGIN <= limit) return;
  const mb = (value) => Math.ceil(value / (1024 * 1024));
  throw new Error(
    `${RECOLOR_PAYLOAD_HEAVY_MARK} used=${mb(bytes)} limit=${mb(limit)}`,
  );
}
