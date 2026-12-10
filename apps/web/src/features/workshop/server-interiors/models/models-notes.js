/*
 * «Интерьеры серверов», свои новые объекты: строка об отброшенном при установке для окна (28.11.2026, int-models). Слова — `models-copy.js`.
 */

import { tr } from "../../../../locales/ui.js";
import { fill } from "../../project-interiors-editor/project-interiors-text.js";
import { INTERIOR_MODELS_NOTE_TEXT } from "./models-copy.js";

/** Строка о том, что не поставлено, для одной записи `unexpressed`; не про объекты — пустая. */
export function interiorModelsNoteLine(item) {
  const template = INTERIOR_MODELS_NOTE_TEXT[item?.kind];
  if (!template) return "";
  if (item.kind === "modelsOff") return fill(tr(template), item.interior || "");
  if (item.kind === "modelsOutside")
    return fill(tr(template), item.interior || "", item.count ?? 0);
  return fill(tr(template), item.name || "", item.interior || "");
}
