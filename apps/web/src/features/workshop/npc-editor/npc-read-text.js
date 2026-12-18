/*
 * Редактор «NPC» (15.12.2026): слова отказа чтения по коду. Главный процесс ставит код в начало текста ошибки (`NPC_MISSING: …`,
 * `apps/desktop/src/npc/npc-ipc.js`), а текст пишет окно — на языке человека (`tr`). Русское сообщение читателя до человека
 * не доходит: на uk, en, de, pl и fr оно торчало бы русской строкой.
 */

import { tr } from "../../../locales/ui.js";

/** Код отказа: из начала текста ошибки главного процесса или из её поля `code`. */
export function npcReadCode(error) {
  const fromText = /^(NPC_[A-Z_]+)\b/.exec(String(error?.message ?? ""));
  if (fromText) return fromText[1];
  const code = String(error?.code ?? "");
  return /^NPC_[A-Z_]+$/.test(code) ? code : "";
}

/** Слова отказа по коду; чужой код и ошибка без кода — общий отказ чтения. */
export function npcReadFailureText(error) {
  switch (npcReadCode(error)) {
    case "NPC_GAME":
      return tr("Выберите папку GTA V Legacy.");
    case "NPC_UNKNOWN":
      return tr("Этого NPC нет в списке.");
    case "NPC_MISSING":
      return tr("Файлов этого NPC нет в вашей игре.");
    case "NPC_DONOR":
      return tr("Такой модели нет в архиве этого NPC.");
    case "NPC_BODY":
      return tr("В модели этого NPC не нашлось тела.");
    case "NPC_ANIMATION":
      return tr("Эта анимация не подходит этому NPC.");
    default:
      return tr(
        "Не удалось прочитать этого NPC из файлов игры. Проверьте, что GTA V Legacy подключена.",
      );
  }
}
