/*
 * Слова плашки арены на GTA 5 RP до «Применить» (09.12.2026): что из работы будет видно в игре и что нет. Группы считает `@modovik/climb-contract/recolor/arena-rp-preview` (те же планировщики, что у сборки,
 * и те же правила «едет / не едет», что у `arenaRpSplit` движка), названия — те же, что у слов после установки (`install-queue/tasks/rp-places-groups.js`, набор `arenas`), и та же фраза
 * «На GTA 5 RP видно: …. Не видно: ….». Словарь — `locales/ui-text/zone-arena-rp-preview-0912.js` и `fr/`.
 */
import { tr } from "../../../locales/ui.js";
import { placesGroupLabel } from "../install-queue/tasks/rp-places-groups.js";

/* Группа, которой нет у слов движка: файлы своих моделей едут, а видны ли они из помещения зала — игрой не проверено. */
const MODELS_INSIDE = "Свои модели внутри зала (в игре не проверено)";

/** Слова плашки или `""`: работа не про GTA 5 RP или в ней нечего ставить. `preview` — ответ `arenaRpPreview`. */
export function arenaRpNoticeText(preview) {
  if (!preview?.applicable || preview.empty) return "";
  const label = placesGroupLabel("arenas");
  const names = (ids) =>
    ids
      .map((id) => tr(id === "models-inside" ? MODELS_INSIDE : label(id)))
      .filter(Boolean)
      .join(", ");
  const seen = names(preview.seen);
  const hidden = names(preview.hidden);
  if (seen && hidden)
    return tr("На GTA 5 RP видно: {0}. Не видно: {1}.")
      .replace("{0}", seen)
      .replace("{1}", hidden);
  if (seen) return tr("На GTA 5 RP видно: {0}.").replace("{0}", seen);
  if (hidden) return tr("На GTA 5 RP не видно: {0}.").replace("{0}", hidden);
  return "";
}
