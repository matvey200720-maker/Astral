/*
 * Отказы установки оптики автора (часть «Прицел на снайперку», 07.12.2026) — словами окна.
 *
 * Главный процесс отдаёт исход КОДОМ в сообщении (`apps/desktop/src/reticle-sniper-author.js`, `SNIPER_OUTCOME_CODES`; отказ
 * переноса кадров — `RETICLE_SNIPER_TRANSPLANT`, `reticle-sniper-transplant.js`): свой `code` ошибки через границу окон Electron не
 * доезжает, а русский текст главного процесса окну на другом языке не годится. Слова — ключи словаря, перевод в момент показа.
 * Ошибка без кода возвращается как есть.
 */

import { tr } from "../../../../locales/ui.js";
import { AUTHOR_OUTCOME_WORDS } from "../../work-install/part-author-files.js";

/* Файл автора уже не тот, что был при открытии части: обновился пакет или сам файл. */
const OUTDATED = AUTHOR_OUTCOME_WORDS.PART_VERSION;

export const SNIPER_OUTCOME_WORDS = Object.freeze({
  PART_VERSION: OUTDATED,
  RETICLE_SNIPER_SHA: OUTDATED,
  PART_SIGNATURE: AUTHOR_OUTCOME_WORDS.PART_SIGNATURE,
  PART_READ_FAILED: AUTHOR_OUTCOME_WORDS.PART_READ_FAILED,
  RETICLE_SNIPER_LOCAL: "Оптику из локального пакета не поставить: его подпись не проверена. Откройте часть из каталога.",
  RETICLE_SNIPER_MISSING: "Файл оптики автора не найден — откройте часть «Прицел на снайперку» в каталоге заново.",
  RETICLE_SNIPER_TRANSPLANT:
    "Оптику этого мода не перенести в прицел: её кадры устроены иначе, чем ждёт Astral. Файлы игры не тронуты.",
});

const OUTCOME_CODE =
  /\b(PART_VERSION|PART_SIGNATURE|PART_READ_FAILED|RETICLE_SNIPER_SHA|RETICLE_SNIPER_LOCAL|RETICLE_SNIPER_MISSING|RETICLE_SNIPER_TRANSPLANT)\b(?::\s*([\s\S]*))?/;

/** Отказ главного процесса с кодом исхода оптики — ошибкой на языке окна; чужую ошибку возвращает как есть. */
export function translateSniperFailure(error) {
  const found = OUTCOME_CODE.exec(String(error?.message || ""));
  if (!found) return error;
  /* Подробность нужна только «не прочитались»: у переноса она — русская причина главного процесса, окну её не показать. */
  const detail = found[1] === "PART_READ_FAILED" ? (found[2] || "").trim() : "";
  return new Error(tr(SNIPER_OUTCOME_WORDS[found[1]]).replace("{0}", () => detail));
}
