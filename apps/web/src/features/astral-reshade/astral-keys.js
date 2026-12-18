/*
 * Клавиши Astral ReShade на странице: список из схемы настроек, назначение с
 * проверкой и пометка к клавише — запрет или предупреждение. Правила — в
 * `@modovik/optimizer/astral-reshade-settings.js` (их же держит главный
 * процесс при записи): нельзя Esc, Enter, кнопки мыши, W A S D и пробел;
 * F12, F10, PrintScreen и клавиша, уже занятая другой строкой, — предупреждение.
 */

import { useCallback, useState } from "react";
import {
  ASTRAL_PANEL_KEY,
  astralKeyForbidden,
  astralKeyWarnings,
} from "@modovik/optimizer/astral-reshade-settings.js";

import { tr } from "../../locales/ui.js";
import { keyText } from "./key-codes.js";

/*
 * Строки списка: клавиша схемы, название, что делает. Подписи — русские литералы
 * для словаря; переводятся там, где рисуются (`tr`), а не при загрузке модуля.
 */
export const KEY_ROWS = Object.freeze([
  ["panel", "Открыть панель", "Открывает и закрывает панель в игре"],
  ["hideAll", "Скрыть всё", "Прячет и возвращает весь Astral ReShade сразу"],
  ["crosshair", "Прицел", "Включает и выключает свой прицел"],
  [
    "hudEdit",
    "Правка интерфейса",
    "Открывает панель сразу на правке интерфейса",
  ],
  ["picture", "Картинка", "Включает и выключает картинку"],
  [
    "compare",
    "Сравнить до и после",
    "Показывает кадр без эффектов, пока клавиша зажата",
  ],
  ["sky", "Небо", "Включает и выключает небо"],
  ["dlss", "DLSS 5", "Включает и выключает DLSS 5"],
]);

const titleOf = (slot) => KEY_ROWS.find((row) => row[0] === slot)?.[1] ?? slot;

/**
 * Пометка к клавише строки: `{ level: "error" | "warning", text }` или `null`.
 * `rejected` — клавиша, которую только что попытались назначить и не смогли.
 */
export function keyNote(slot, key, keys, rejected = null) {
  if (rejected)
    return {
      level: "error",
      text: tr("«{0}» назначить нельзя: клавиша нужна игре.").replace(
        "{0}",
        keyText(rejected),
      ),
    };
  const first = astralKeyWarnings(key, slot, keys)[0];
  if (!first) return null;
  if (first.why === "steam")
    return {
      level: "warning",
      text: tr("F12 делает снимок экрана Steam — он сработает и тут."),
    };
  if (first.why === "reshade")
    return {
      level: "warning",
      text: tr("Эту клавишу занимает ReShade: эффекты и снимок экрана."),
    };
  return {
    level: "warning",
    text: tr("Уже назначена: {0}.").replace("{0}", tr(titleOf(first.slot))),
  };
}

/**
 * Назначение клавиш: `assign(slot, key)` пишет в настройки, запрещённую клавишу
 * не пишет, а запоминает для пометки. Снять клавишу панели нельзя: без неё
 * панель не открыть, поэтому вместо «снять» возвращается Insert.
 */
export function useKeyAssign(patchSettings) {
  const [rejected, setRejected] = useState({});
  const assign = useCallback(
    (slot, key) => {
      if (key && astralKeyForbidden(key)) {
        setRejected((current) => ({ ...current, [slot]: key }));
        return;
      }
      setRejected((current) => {
        if (!(slot in current)) return current;
        const next = { ...current };
        delete next[slot];
        return next;
      });
      const value = slot === "panel" && !key ? { ...ASTRAL_PANEL_KEY } : key;
      void patchSettings({ keys: { [slot]: value } });
    },
    [patchSettings],
  );
  return { assign, rejected };
}
