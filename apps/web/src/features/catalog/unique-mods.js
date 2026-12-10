// «Уникальные» (владелец 25.11.2026): моды, которые есть только у того, кто их получил (сейчас — из праздничных призов; главный
// процесс подмешивает их в каталог с пометкой `unique`). Пункт «Уникальные» рядом с проектами появляется только в разделе, где у
// человека такие есть; включён — в выдаче только они, выбранный проект не учитывается. Выбор живёт в сеансе каталога, а не в
// «проекте» приложения: сборки и мастерская его не видят.
import { catalogSectionOfMod } from "../../components/desktop/catalog/catalogSections.js";

/** Значение пункта в меню фильтра проектов. */
export const UNIQUE_FILTER = "unique";

export const isUniqueMod = (mod) => mod?.unique === true;

/** Только уникальные моды каталога; пусто — тот же пустой массив, чтобы не пересчитывать выдачу. */
const NONE = Object.freeze([]);
export function uniqueModsOf(mods) {
  const list = (mods || []).filter(isUniqueMod);
  return list.length ? list : NONE;
}

/** Есть ли уникальные в разделе `category`. */
export const uniqueInSection = (uniques, category) =>
  uniques.some((mod) => catalogSectionOfMod(mod) === category);
