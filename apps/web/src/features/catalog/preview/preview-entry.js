import { loopPreviewModeOfPart } from "../../live-loop/loop-preview-source.js";
import { partWorkshopKind } from "../part-workshop.js";
import { placeKindOf } from "./place-kind.js";
import { PREVIEW_VIEW_KINDS } from "./preview-source.js";

/*
 * Точка входа «Предпросмотра» для мода целиком (Каталог 2.0, предпросмотр, круг 2, 14.11.2026): мод «Миникарта», «Таймцикл», «Прицел» или «Арена» из каталога — не часть редукса,
 * компонентов у него нет, но пакет с файлами тот же, и вид правки узнаётся тем же `partWorkshopKind`. Части мест (дороги, растительность, мегамолл — штатная сцена мастерской с листами
 * автора, WP5 26.11.2026) вида правки не имеют: их узнаёт `placeKindOf` по слоту каталога. Лёгкий модуль без React: годится для условия показа кнопки.
 * Само окно — `ModPreviewWindow.jsx` (лениво). Сборка и мод без пакета вида не имеют (`partWorkshopKind` отвечает пусто), поэтому кнопки у них нет.
 */

/** Вид предпросмотра мода (`minimap`, `timecycle`, `crosshair`, `arenas`, `places`) или `""`, если смотреть у него нечего. */
export function previewKindOfMod(mod) {
  const kind = partWorkshopKind(mod) || placeKindOf(mod);
  if (PREVIEW_VIEW_KINDS.includes(kind)) return kind;
  /* Трассер, попадания и килл-эффект — только когда у режима есть записанная живая петля: нет её — вида нет, и кнопка не рисуется (пустых плашек нет). */
  return loopPreviewModeOfPart(mod);
}

/** Есть ли у мода полный предпросмотр: показывать ли кнопку «Предпросмотр». */
export const canPreviewMod = (mod) => previewKindOfMod(mod) !== "";
