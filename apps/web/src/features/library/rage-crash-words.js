/*
 * «Деревья» и «Растительность» на папке клиента RAGE MP: слова строки поставленной работы в «Библиотеке» (17.12.2026, слово владельца по тикету игрока: «проблема была в растительности и деревьях»).
 *
 * На такой папке игра вылетает при загрузке (`apps/desktop/src/rage-trees-veg-guard.js`). Новые «Применить» там отказывают до записи, а то, что встало раньше, строка называет прямо и ведёт к
 * штатному «Убрать из игры» (корзина ряда, `LibraryRows.jsx`): отдельного окна нет. Слова встают на место «На GTA 5 RP видно: …» (`useRpWords.js`, `install-queue/tasks/rp-words.js`).
 */

import { tr } from "../../locales/ui.js";

/** Слоты плиток, работы которых на папке клиента RAGE MP роняют игру (`WORKSHOP_RECORD_KEYS`: `trees`, `vegetation`). */
export const RAGE_CRASH_SLOTS = Object.freeze(["trees", "vegetation"]);

/** Установка мастерской — деревья или «Растительность»: слоты юнита (`readWorkshopInstallUnits`). */
export const isRageCrashUnit = (unit) =>
  Array.isArray(unit?.slots) &&
  unit.slots.some((slot) => RAGE_CRASH_SLOTS.includes(slot));

/** Слова строки: на языке окна сейчас (через словарь, не при загрузке модуля). */
export const rageCrashWords = () =>
  tr(
    "На GTA 5 RP с этим игра вылетает при загрузке, чиним. Нажмите «Убрать из игры».",
  );

/**
 * Отказ главного процесса «Применить» на папке клиента RAGE MP (`rage-trees-veg-1712`): код стоит в конце текста ошибки. Пересборки «Растительности» поверх другой работы
 * (`install-queue/tasks/recolor.js`, `trees.js`) по нему оставляют уже стоящую растительность как есть: она на этой папке не собирается заново, а строка «Библиотеки» предупреждает о ней.
 */
export const isRageMpCrashRefusal = (error) =>
  /RAGE_MP_(?:TREES|VEGETATION)_CRASH/.test(
    String(error?.message ?? error ?? ""),
  );
