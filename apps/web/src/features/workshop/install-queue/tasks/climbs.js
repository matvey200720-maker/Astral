/*
 * Залазы в игру.
 *
 * Проверка плана нужна коду — она ловит несовпадение папки игры и занятый
 * слот, — но человеку незачем знать, что шагов два. Он нажал «Применить»;
 * проверка идёт внутри применения и видна шагом «Подготовка».
 *
 * Готовность «к модам» здесь не спрашивается: она про ASI-загрузчик для
 * папки `mods`, а залазы едут прямой схемой слоя Astral — в настоящий
 * `update.rpf`, без загрузчика. Что мешает установке на самом деле —
 * запущенная игра, обновление в лаунчере, тень папки `mods`, чужой слой
 * Astral, — проверяет главный процесс и называет прямо.
 */

import {
  applyClimbCustomization,
  planClimbCustomization,
} from "../../../../api.js";
import { locateLegacyTarget } from "../game-root.js";
import { ENGINE_STATE_KEYS } from "../../../../components/desktop/workshop/workshop-project/installation-record.js";
import { keepProjectInstallation } from "../project-installs.js";

export const CLIMBS_INSTALL_KIND = "local-legacy-climbs";

/*
 * Что из ответа главного процесса остаётся в записи об установке.
 *
 * Ответ — это `{ ...состояние движка, ...сводка набора, … }` (`applyClimbCustomization`): состояние движка
 * (`targets`, `restorePoints`, `installed`, …) с каждой работой игрока толще, и копия в каждой записи проекта
 * переполняла хранилище окна (разбор 16.12.2026). Нужны скаляры (`modId`, `installId`, `status`, `gameRoot`,
 * `targetId`, `installedAt`, `digest`, …) и четыре небольших поля сводки набора. Остальное — большие
 * массивы и объекты движка — в проект не идёт.
 */
const SUMMARY_FIELDS = new Set([
  "resources",
  "markers",
  "emission",
  "overlaps",
]);

export function climbRecordOf(installed) {
  const kept = {};
  for (const [key, value] of Object.entries(installed || {})) {
    if (ENGINE_STATE_KEYS.includes(key)) continue;
    if (value === null || typeof value !== "object" || SUMMARY_FIELDS.has(key))
      kept[key] = value;
  }
  return kept;
}

/**
 * `textures` — текстуры меток, нарисованные редактором в момент нажатия:
 * `{ spot: { data, width, height }, … }`, PNG в base64. Они едут только в
 * план: главный процесс собирает по ним модели, запоминает готовый пакет за
 * планом, и установка ставит ровно его — второй раз пять картинок через мост
 * окна не гоняются.
 *
 * @param {{project: object, design: object, textures?: object, report?: Function}} input
 */
export async function installClimbs({
  project,
  design,
  textures = {},
  report,
}) {
  const game = await locateLegacyTarget();
  const payload = {
    projectId: project.id || design.designId,
    design,
    gameRoot: game.path,
    targetId: game.id,
  };
  report?.({ step: "prepare" });
  const plan = await planClimbCustomization({ ...payload, textures });
  const installed = await applyClimbCustomization({
    ...payload,
    planId: plan.planId,
  });
  /*
   * Слот у залазов один: движок снял прежнюю метку этого проекта, и в списке
   * установок ей больше не место. Без этого список копил по записи на каждое
   * «Применить» — правка цвета давала вторую «активную» работу, которой в
   * игре нет.
   */
  const record = {
    ...climbRecordOf(installed),
    replacesInstallIds: (project.installations || [])
      .filter(
        (item) =>
          item.kind === CLIMBS_INSTALL_KIND &&
          item.status === "active" &&
          item.installId !== installed.installId,
      )
      .map((item) => item.installId),
  };
  /* Работа уже в игре. Не легла запись в проект (хранилище окна полно) — это не отказ, а предупреждение к итогу:
     иначе «Повторить» ставил бы то же заново. */
  const { warning } = keepProjectInstallation(project.id, record, {
    title: project.name,
  });
  return {
    record,
    installed: climbRecordOf(installed),
    ...(warning ? { warning } : {}),
  };
}
