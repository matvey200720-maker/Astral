/*
 * «Интерьеры серверов»: своя картинка взятого листа — той же рамкой, что у арены (`SurfacePicture`): щелчок или брошенный файл, крестик
 * возвращает лист игры. Картинка ложится на весь лист или в выбранные щелчками места развёртки — так её ставит установка. Блеск листа остаётся.
 */

import ActionRows from "../../../components/ui/ActionRows.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import SurfacePicture from "../../../components/ui/SurfacePicture.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";
import {
  HANGAR_EMBLEM_ACCEPT,
  convertedImageText,
  saveHangarEmblem,
  useHangarEmblemUrl,
} from "../hangar-editor/hangar-emblem.js";

/**
 * Картинка, что уже лежит на листе, а здесь не ставится (здание снаружи, старый черновик): видна, с причиной словами, и убирается.
 */
export function ServerSheetBlockedPicture({ title, asset, reason, onClear }) {
  useTr();
  const url = useHangarEmblemUrl(asset);
  return (
    <>
      <div
        className="majestic-sheet-preview is-picture"
        role="img"
        aria-label={`${tr("Своя картинка")} · ${title}`}
      >
        {url ? <img src={url} alt="" /> : null}
      </div>
      <p className="fx-hint">{tr(reason)}</p>
      <ActionRows
        label={title}
        actions={[
          {
            id: "sheet-picture-clear",
            label: tr("Убрать картинку"),
            onClick: onClear,
          },
        ]}
      />
    </>
  );
}

/*
 * Куда ложится картинка. Выбирать нечего (развёртка плиткой или одно место) — выбора нет вовсе, только причина. `places` — места листа помещения
 * (`state`, `islands`, `tiled`), `placing` — идёт выбор, `chosen` — сколько выбрано, `onPlacing(идёт)`.
 */
function SheetPlaces({ places }) {
  const { state, islands, tiled, placing, chosen, onPlacing } = places;
  if (state === "off") return null;
  if (state === "counting")
    return <p className="fx-hint">{tr("Считаем места на листе…")}</p>;
  const choosable = islands.length > 1;
  /* Выбирать нечего и ничего не выбрано — выбора нет, одна строка почему. Выбранное раньше (в другом виде) снимается и там, где отмечать нечего. */
  if (!choosable && !chosen)
    return (
      <p className="fx-hint">
        {state === "failed"
          ? tr("Не получилось посчитать места на этом листе.")
          : tiled
            ? tr("Развёртка этого листа идёт плиткой: место одно — весь лист.")
            : tr("У этого листа в помещении одно место: выбирать нечего.")}
      </p>
    );
  return (
    <>
      <SegmentedControl
        label={tr("Куда ложится картинка")}
        size="sm"
        options={[
          { value: "whole", label: tr("Весь лист") },
          { value: "places", label: tr("Выбранные места") },
        ]}
        value={placing || chosen ? "places" : "whole"}
        onChange={(value) => onPlacing(value === "places")}
      />
      {!choosable ? (
        <p className="fx-hint">
          {trFill(
            tr(
              "Выбрано мест: {0}. Здесь отмечать нечего: «Весь лист» снимает выбор.",
            ),
            chosen,
          )}
        </p>
      ) : placing ? (
        <p className="fx-hint">
          {chosen
            ? trFill(
                tr(
                  "Выбрано мест: {0}. Щелчок по месту в кадре добавляет или убирает его.",
                ),
                chosen,
              )
            : tr(
                "Щёлкните по месту в кадре. Пока ничего не выбрано, картинка на всём листе.",
              )}
        </p>
      ) : null}
    </>
  );
}

/** `title` — имя листа в панели; `look` — его облик; `onPicture(картинка)`, `onClear()`, `onNotice(текст, тон)`; `places` — места картинки (`SheetPlaces`) или `null`. */
export default function ServerSheetPicture({
  title,
  look,
  places = null,
  onPicture,
  onClear,
  onNotice,
}) {
  useTr();
  const asset = look?.mode === "picture" ? look.picture.asset : "";
  const url = useHangarEmblemUrl(asset);
  const take = async (file) => {
    try {
      const saved = await saveHangarEmblem(file);
      onPicture(saved);
      if (saved.converted)
        onNotice?.(convertedImageText(saved.converted), "info");
    } catch (error) {
      onNotice?.(String(error?.message || error), "error");
    }
  };
  return (
    <>
      <SurfacePicture
        label={`${tr("Своя картинка")} · ${title}`}
        inputLabel={`${title}: ${tr("файл своей картинки")}`}
        src={asset ? url : ""}
        empty={tr("Своя картинка")}
        emptyCaption="PNG, JPG, WebP"
        caption={asset ? look.picture.name || tr("из файла") : ""}
        accept={HANGAR_EMBLEM_ACCEPT}
        dropSelf
        onFile={take}
        onClear={asset ? onClear : null}
        clearLabel={tr("Вернуть как в игре")}
      />
      {asset && places ? <SheetPlaces places={places} /> : null}
    </>
  );
}
