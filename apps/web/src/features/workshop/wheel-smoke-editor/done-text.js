import { describeWheelSmoke } from "@modovik/ptfx-studio/wheel-smoke.js";
import { trFill } from "../../../locales/tr-fill.js";

/**
 * Итог установки «Настройки автомобиля». Необычный `carcols.meta` дополнения Astral не трогает (`vehicle-sirens-install.js`: `report.skipped`, 27.11.2026):
 * итог называет такие файлы и говорит, что маячки в них остались как были.
 */
export function doneText(result) {
  const summary = result?.summary || describeWheelSmoke(result?.project);
  const done = trFill(
    "Настройка автомобиля установлена: {0}. Перезапустите игру.",
    summary,
  );
  const skipped = (result?.sirens?.skipped || [])
    .map((item) => String(item?.entry || ""))
    .filter(Boolean);
  if (!skipped.length) return done;
  return `${done} ${trFill(
    "Маячки в этих файлах остались как были, Astral не смог их разобрать: {0}.",
    skipped.join(", "),
  )}`;
}
