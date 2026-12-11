/*
 * Склейка «несколько своих вещей на одной вещи игры» — в очередь установок мастерской (задача владельца 10.12.2026, только альфа за V1).
 *
 * Ставит Desktop (`applyClothingCombo`, `apps/desktop/src/clothing-combo.js`): детали собираются в одну модель и ложатся на выбранную
 * вещь игры тем же путём, что заменёнка. Работа очереди — по вещи игры: вторая склейка на ту же вещь сменяет первую (так же решает
 * Desktop, «новый мод старше»), и итог называет, что ушло («Заменено: …», `comboDoneText`). Отказ — фраза по коду на языке окна,
 * подробность — в журнал (`combo-words.js`).
 */

import { applyClothingCombo } from "../../../../api.js";
import {
  comboDoneText,
  comboRefusalInLanguage,
} from "../../../clothing/combo-words.js";
import { applyWorkshopWork } from "../apply.js";
import { locateLegacyTarget } from "../game-root.js";
import { REPLACING_INSTALL_STEPS } from "../queue.js";
import { workSignature } from "../signature.js";

/** Ключ работы — вещь игры, на которую ставится склейка (пол, вид, номер): одна склейка на вещь. */
export function comboWorkKey(target) {
  const folder = String(target?.folder || "").toLowerCase();
  const component = String(target?.component || "").toLowerCase();
  const drawable = Number.isInteger(target?.drawable) ? target.drawable : -1;
  return `clothing-combo:${folder}:${component}:${drawable}`;
}

/**
 * Поставить склейку. `request` — запрос Desktop `{ target, parts, name, server?, replace? }` (`combo-request.js` собирает его из
 * черновика), папку и установку игры (`gameRoot`, `targetId`) работа добавляет сама при старте; `title` — имя склейки для «Загрузок» и итога. Возвращает, встала ли работа в очередь.
 */
export function applyClothingComboWork({
  request,
  title,
  editor,
  coverImage = "",
  notify,
  apply = applyClothingCombo,
  enqueue = applyWorkshopWork,
  locate = locateLegacyTarget,
}) {
  const name = String(title || request?.name || "");
  return enqueue({
    key: comboWorkKey(request?.target),
    signature: workSignature(request),
    title: name,
    editor,
    coverImage,
    frame: false,
    steps: REPLACING_INSTALL_STEPS,
    /* GTA V открыта — работа ждёт её закрытия и встаёт сама. */
    waitForGame: true,
    notify,
    run: async () => {
      try {
        /* Папка и установка игры — те же, что у остальных работ очереди: без них Desktop искал игру в своей папке («not a GTA V
           installation»), а запись в игру отказывала («Установка GTA V больше не найдена») — окно Electron на песочнице игры, 11.12.2026. */
        const game = await locate();
        return await apply({
          ...request,
          gameRoot: game.path,
          targetId: game.id,
        });
      } catch (error) {
        throw comboRefusalInLanguage(error, name);
      }
    },
    doneText: (result) => comboDoneText(result, name),
  });
}
