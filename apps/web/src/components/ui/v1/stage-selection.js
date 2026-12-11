/*
 * Правило выделения на кадре нового вида мастерской (слово владельца 10.12.2026, правка 2 к V1: «нахуя поднимать небо, выделять»).
 *
 * Объект на предпросмотре не поднимается и не подсвечивается там, где и так ясно, что редактируешь. Тонкая обводка — только где без неё
 * непонятно, что выбрано. Редактор говорит это каркасу сам: `<EditorShell selection="outline">`; по умолчанию в V1 — `"none"`.
 *
 * Модуль без листа стилей и без тяжёлых зависимостей: его берёт `EditorShell`, а тот едет в стартовом куске.
 */
import { createContext, useContext } from "react";

/** Режимы: `legacy` — прежняя мастерская (выключатель V1 выключен), редактор делает как раньше. */
export const STAGE_SELECTION_MODES = Object.freeze([
  "legacy",
  "none",
  "outline",
]);

export const StageSelectionContext = createContext("legacy");

/** Режим из параметра `selection` каркаса; неизвестное значение — `none`. */
export const stageSelectionMode = (v1, selection) => {
  if (!v1) return "legacy";
  return selection === "outline" ? "outline" : "none";
};

/** Что можно делать с выбранным объектом на кадре. В `legacy` — всё, как было; в V1 подъёма и подсветки нет. */
export function stageSelectionLook(mode) {
  if (mode === "outline")
    return { mode, legacy: false, lift: false, glow: false, outline: true };
  if (mode === "none")
    return { mode, legacy: false, lift: false, glow: false, outline: false };
  return {
    mode: "legacy",
    legacy: true,
    lift: true,
    glow: true,
    outline: true,
  };
}

/** Для сцены редактора: `{ mode, legacy, lift, glow, outline }`. Вне каркаса — `legacy`. */
export const useStageSelection = () =>
  stageSelectionLook(useContext(StageSelectionContext));
