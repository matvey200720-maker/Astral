/*
 * Редактор «NPC» (15.12.2026): слова отказов плана, «Применить» и «Убрать из игры» по коду. Главный процесс ставит код
 * в начало текста ошибки (`apps/desktop/src/npc/npc-ipc.js`, `withRefusalCode`): свой `code` через границу окон Electron не
 * доезжает, а русский текст службы человеку на другом языке не годится. Слова — ключи словаря, перевод — в `tr`.
 * Ошибка без кода NPC (игра запущена, занятый файл, чужая работа) возвращается как есть: её слова ведёт очередь
 * установок (`utils/installFailure.js`).
 */

import { tr } from "../../../locales/ui.js";
import { npcReadCode } from "./npc-read-text.js";

/**
 * Код отказа → слова (русский ключ словаря). Каждый код, который главный процесс может выбросить на пути плана,
 * «Применить» и «Убрать» (`apps/desktop/src/npc/*.js`, кроме чтения и «Своей модели»), обязан быть здесь: сторож —
 * `tests/npc-refusal-words.test.js`.
 */
export const NPC_INSTALL_WORDS = Object.freeze({
  /* Только окно: моста с главным процессом нет (`api.js: npcOnlyDesktop`), в `apps/desktop/src/npc` этого кода нет. */
  NPC_DESKTOP:
    "NPC ставятся только в Astral Desktop — перезапустите приложение, если оно уже открыто.",
  NPC_GAME: "Выберите папку GTA V Legacy.",
  NPC_EDITION: "NPC ставятся только в GTA V Legacy.",
  NPC_BUSY:
    "Лаунчер обновляет или проверяет GTA V. Дождитесь завершения операции.",
  NPC_BUILD: "В папке игры нет GTA5.exe: сборку игры определить нечем.",
  NPC_FOREIGN:
    "В update.rpf на этом месте уже лежит чужая заплатка, скорее всего из обновления игры. Редактор NPC её не затрёт: проверьте файлы игры и повторите.",
  NPC_SPACE: "На диске игры мало места: нужно около {0} МБ, свободно {1} МБ.",
  NPC_PLAN: "План NPC устарел — нажмите «Применить» ещё раз.",
  NPC_BUILD_CHANGED:
    "Игра обновилась после того, как заплатки были собраны. Нажмите «Применить» ещё раз: заплатки соберутся из новых файлов.",
  NPC_PAYLOAD:
    "Файл заплатки изменился после сборки — нажмите «Применить» ещё раз.",
  NPC_EMPTY: "Нечего менять: у NPC нет изменений.",
  NPC_DONOR: "Эта модель не подходит этому NPC. Выберите другую.",
  NPC_MISSING: "Файлов этого NPC нет в вашей игре.",
  NPC_UNKNOWN: "Этого NPC нет в списке.",
  NPC_ARCHIVE:
    "Не удалось открыть архив игры с этим NPC. Проверьте файлы игры.",
  NPC_RECOLOUR:
    "У этой модели нет цветовых листов тела, которые можно перекрасить.",
  NPC_ALPHA: "Этой модели нельзя дать прозрачность.",
  NPC_LABEL: "Надпись не легла на модель. Проверьте текст и модель.",
  NPC_TARGET: "Путь заплатки недопустим. Нажмите «Применить» ещё раз.",
  NPC_ANIMATION: "Эта анимация не подходит этому NPC.",
  NPC_VARIATION:
    "Раскладка этого NPC устроена иначе, чем ждёт Astral. Файлы игры не тронуты.",
  /* «Своя модель» (17.12.2026): установка в игру. */
  NPC_OWN_NONE: "Своя модель не подготовлена: выберите файл .glb заново.",
  NPC_OWN_DONOR: "Вместо NPC встаёт либо своя модель, либо модель игры.",
  NPC_OWN_BUILD:
    "Не получилось собрать свою модель для игры. Попробуйте другой файл.",
});

/* Код NPC, которого нет в таблице: общие слова по тому, что делали. */
const GENERAL_WORDS = Object.freeze({
  install: "Не удалось поставить NPC в игру. Попробуйте ещё раз.",
  remove: "Не удалось убрать NPC из игры. Попробуйте ещё раз.",
});

/* Нехватка места: числа главный процесс пишет в тексте («нужно около 120 МБ, свободно 80 МБ»). */
const SPACE_NUMBERS = /нужно около (\d+) МБ, свободно (\d+) МБ/;
const SPACE_WITHOUT_NUMBERS =
  "На диске игры мало места. Освободите место и попробуйте ещё раз.";

/** Слова отказа по коду; `operation` — «install» (план и «Применить») или «remove». */
export function npcInstallFailureText(error, operation = "install") {
  const code = npcReadCode(error);
  if (!code) return "";
  if (code === "NPC_SPACE") {
    const found = SPACE_NUMBERS.exec(String(error?.message ?? ""));
    return found
      ? tr(NPC_INSTALL_WORDS.NPC_SPACE)
          .replace("{0}", () => found[1])
          .replace("{1}", () => found[2])
      : tr(SPACE_WITHOUT_NUMBERS);
  }
  const key = NPC_INSTALL_WORDS[code];
  return tr(key || GENERAL_WORDS[operation] || GENERAL_WORDS.install);
}

/**
 * Отказ главного процесса с кодом NPC — ошибкой на языке окна; чужая ошибка (без кода NPC) возвращается как есть.
 * Зовётся из работ очереди установок (`install-queue/tasks/npc.js`).
 */
export function translateNpcFailure(error, operation = "install") {
  const text = npcInstallFailureText(error, operation);
  if (!text) return error;
  return Object.assign(new Error(text), { code: npcReadCode(error) });
}
