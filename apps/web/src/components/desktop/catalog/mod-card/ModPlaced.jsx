import { serverById } from "@modovik/clothing/taxonomy";
import { tr, useTr } from "../../../../locales/ui.js";
import { dataLangOf } from "../data-lang.js";
import Button from "../../../ui/Button.jsx";
import ClothingPairArt from "../../clothing/ClothingPairArt.jsx";
import { coverUrlOf } from "../../../../features/library/mod-picture.js";
import { placedItemName } from "../../../../features/library/clothing-placements.js";
import { bareCentimetres, usePlacedArms } from "../../../../features/clothing/arms-at-place.js";

const NO_MODEL = () => "";

/*
 * «Стоит в игре — на «вещь», проект» (25.10.2026, владелец: из библиотеки на карточку мода — видно, что он активен и на что
 * поставлен). Замененка одежды ставится не своим id, а пакетом на вещь сервера, поэтому «Установить» сам по себе не знает, что мод
 * уже стоит; говорит запись установки (`clothing-placements.js` → `placementsOfMod`): на какой вещи и на каком проекте. Строки —
 * цветом готовности, как «можно запускать» у поставленного мода.
 *
 * Пара «вещь → заменёнка» (27.10.2026, слова владельца: «превью делится пополам, посередине стрелочка»): у записи с картинкой вещи над строкой
 * та же пара, что у плитки «Библиотеки» (`ClothingPairArt`): слева обычная вещь, справа — на что заменена (обложка мода).
 *
 * Руки (10.12.2026, к 1.0.31, жалоба владельца «пропали руки»): верх, поставленный до 1.0.30 на место, под которое игра ставит торс с закрытыми руками, оставляет
 * в игре голую полосу между рукавом и кистью (`arms-at-place.js`). Под такой записью — предупреждение и «Переставить» (`onMove`): окно выбора места, где плохих мест нет.
 * Торс места игра не описала — мягкая строка с той же кнопкой. `modelOf(catalogModId)` — модель витрины мода: по ней меряется рукав.
 */
export default function ModPlaced({ placed = [], cover = "", modelOf = NO_MODEL, onMove = null }) {
  useTr();
  const arms = usePlacedArms(placed, modelOf);
  if (!placed.length) return null;
  return (
    <div className="mod-card-placed" role="status">
      {placed.map((entry) => {
        const project = entry.server ? serverById(entry.server)?.label || "" : "";
        const item = placedItemName(entry);
        const risk = arms.get(entry.id);
        return (
          <div className="mod-card-placed-entry" key={entry.id}>
            {(entry.itemPicture || entry.game) && (
              <span className="mod-card-placed-pair">
                <ClothingPairArt itemImage={entry.itemPicture} game={entry.game} modImage={coverUrlOf(entry.cover) || cover} />
              </span>
            )}
            <p className="mod-card-after is-ready">
              <span>{tr("Стоит в игре")}</span>
              {item && (
                <>
                  {": "}
                  <span lang={dataLangOf(item)}>{`«${item}»`}</span>
                </>
              )}
              {project ? ` · ${project}` : ""}
            </p>
            {risk && (
              <div className="mod-card-placed-arms">
                <p className={`mod-card-after${risk.verdict === "cut" ? " is-warning" : ""}`}>
                  {risk.verdict === "cut"
                    ? tr(
                        "На этом месте в игре пропадают предплечья: игра ставит под эту вещь торс с закрытыми руками, и между рукавом и кистью голая полоса около {cm} см. Переставьте вещь на подходящее место, а эту заменёнку снимите в «Библиотеке».",
                      ).replace("{cm}", String(bareCentimetres(risk.bare)))
                    : tr("Торс игры под этой вещью неизвестен. Если в игре пропали предплечья, переставьте вещь на другое место.")}
                </p>
                {onMove && (
                  <Button variant="secondary" size="sm" onClick={onMove}>
                    {tr("Переставить на подходящее место")}
                  </Button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
