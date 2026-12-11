/*
 * Слова склейки «несколько своих вещей на одной вещи игры» на языке окна (задача владельца 10.12.2026, только альфа за V1).
 *
 * Отказ Desktop (`apps/desktop/src/clothing-combo.js`, `packages/clothing/combo.js`) приходит по-русски и с подробностью для разбора: окно
 * показывает фразу по коду на языке окна (решение ведущей 11.12: «фраза по коду на 6 языках, подробность — в журнал»), а полный текст
 * Desktop уходит в журнал приложения. Чья деталь отказала — её имя из каталога (данные) или «Деталь N» — ставится перед фразой.
 *
 * Итог установки: «установлена» и, если на этой вещи игры стояла прежняя склейка, «Заменено: …» (`replacedNames`, слово ведущей 11.12:
 * в «Загрузках» строки не держим, всплывашки достаточно).
 */

import { desktopHost } from "../../api.js";
import { currentUiLanguage, tr } from "../../locales/ui.js";
import { newestWinsLine } from "../downloads/newest-wins.js";
import { installNotice } from "./install-words.js";

/* Фраза по коду отказа. Ключи — русские строки словаря (`zone-clothing-combo-1112.js`). */
export const COMBO_REFUSALS = Object.freeze({
  CLOTHING_COMBO_PARTS:
    "Склейка — от двух до четырёх вещей, и хотя бы одна из каталога.",
  CLOTHING_COMBO_TARGET:
    "Склейка ставится на одежду игры целиком: не на аксессуар и не на один её цвет.",
  CLOTHING_COMBO_PART: "Деталь склейки не прочиталась.",
  CLOTHING_COMBO_POSE: "Сдвиг, поворот или размер детали — за пределами.",
  CLOTHING_COMBO_BONE: "Своей модели нужна кость: выберите «На кость».",
  CLOTHING_COMBO_VARIANT: "У вещи нет выбранной расцветки.",
  CLOTHING_COMBO_UV:
    "Картинка вещи повторяется по модели — в общий лист склейки она не ложится.",
  CLOTHING_COMBO_PALETTE:
    "Цвет вещи берётся из палитры — в склейку она пока не ложится.",
  CLOTHING_COMBO_TEXTURE: "У вещи нет картинки расцветки.",
  CLOTHING_COMBO_GLB: "Свою модель .glb не получилось прочитать.",
  CLOTHING_COMBO_INCOMPATIBLE:
    "Вещь не подходит к этой вещи игры: другой пол или другое место тела.",
  CHANNEL_DENIED: "Несколько вещей на одной вещи игры — пока только в альфе.",
});

const FALLBACK = "Склейка не собралась. Подробности — в журнале.";

/* Чья деталь: Desktop начинает отказ с «имя»: или «Деталь N:» (`labelOf` в `clothing-combo.js`). */
const NAMED = /^«([^»]{1,120})»:\s/;
const NUMBERED = /^Деталь (\d{1,2})[:\s]/;

/** Имя детали из отказа Desktop: имя вещи как есть (данные каталога), номер — словами окна. Нет — пусто. */
export function comboPartLabel(message) {
  const text = String(message ?? "");
  const named = NAMED.exec(text);
  if (named) return tr("«{name}»").replace("{name}", named[1]);
  const numbered = NUMBERED.exec(text);
  return numbered ? tr("Деталь {n}").replace("{n}", numbered[1]) : "";
}

/** Отказ склейки на языке окна: фраза по коду, перед ней — чья деталь. Чужой код — `null` (его скажет очередь установок, как у всех). */
export function comboRefusalWords(error) {
  const code = String(error?.code || "");
  if (!code.startsWith("CLOTHING_COMBO_") && code !== "CHANNEL_DENIED")
    return null;
  const phrase = tr(COMBO_REFUSALS[code] || FALLBACK);
  const label = comboPartLabel(error?.message);
  return label
    ? tr("{part}: {text}").replace(/\{(part|text)\}/g, (_, key) =>
        key === "part" ? label : phrase,
      )
    : phrase;
}

/** Подробность отказа — в журнал приложения; сбой записи склейку не трогает. */
export function writeComboRefusalLog(title, error) {
  try {
    const host = desktopHost();
    void Promise.resolve(
      host?.writeAppLog?.({
        level: "warn",
        source: "install",
        message: `[clothing-combo] «${String(title || "")}» ${String(error?.code || "")}: ${String(error?.message || error || "")}`,
      }),
    ).catch(() => {});
  } catch {
    /* журнал недоступен — отказ уже показан */
  }
}

/** Отказ Desktop → ошибка с фразой окна (код тот же); подробность — в журнал. Незнакомый отказ возвращается как есть. */
export function comboRefusalInLanguage(error, title = "") {
  const words = comboRefusalWords(error);
  if (!words) return error;
  writeComboRefusalLog(title, error);
  return Object.assign(new Error(words), {
    code: error.code,
    comboDetail: String(error?.message || ""),
  });
}

/**
 * «Установлено» склейки: оговорки установки (`installNotice`) или «установлена в GTA V», а если на этой вещи игры стояла прежняя
 * склейка — «Заменено: …». Слова — на языке окна в момент итога (`language`).
 */
export function comboDoneText(result, name, language = currentUiLanguage()) {
  const head =
    installNotice(result, name)?.text ||
    tr("«{0}» установлена в GTA V").replace("{0}", String(name || ""));
  const replaced = Array.isArray(result?.replacedNames)
    ? result.replacedNames.filter((item) => typeof item === "string" && item)
    : [];
  const line = newestWinsLine({ replacedNames: replaced }, language);
  /* Две фразы — через точку: «установлена в GTA V. Заменено: …». */
  return line ? `${head.replace(/[.!…]?$/, ".")} ${line}` : head;
}
