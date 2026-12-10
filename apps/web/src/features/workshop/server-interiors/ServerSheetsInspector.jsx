/* «Интерьеры серверов»: колонка «Листы» — общий инспектор листов Majestic с листами кадра и правками этого интерьера. */

import MajesticSheetsInspector from "../majestic-interiors-editor/MajesticSheetsInspector.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import ServerSheetExtras from "./ServerSheetExtras.jsx";
import ServerSheetPicture, {
  ServerSheetBlockedPicture,
} from "./ServerSheetPicture.jsx";
import { exteriorSheetLabel } from "./server-interiors-exterior-sheet-labels.js";
import { OVERLAY_TONE_REASON } from "./server-interiors-overlays.js";
import { OUTSIDE_PICTURE_REASON } from "./use-server-interior-sheets.js";

const NO_FILL = Object.freeze(["fill"]);
/* Щелчок по вещи в кадре берёт вещь (решение о выделении 31.10) — слова о листах говорят это, а не «по месту». */
const SHEETS_INTRO =
  "Лист — картинка, которой покрыта стена, пол или вещь. Выберите лист в списке или нажмите по стене, полу или потолку в кадре; листы вещи — в «Из чего».";

/**
 * `sheets` — из `useServerInteriorSheets`; снаружи у листов здания свои человеческие имена. `onFlyToSheet(имя)` — перелёт к листу: взяли лист строкой
 * списка — камера летит туда, где он виден.
 */
export default function ServerSheetsInspector({
  sheets,
  outside,
  loading,
  project,
  unitId,
  label,
  onNotice,
  absent,
  onFlyToSheet = null,
}) {
  useTr();
  const overlay = sheets.overlays?.has(sheets.sheet) || false;
  return (
    <MajesticSheetsInspector
      sheets={sheets.frameSheets}
      looks={sheets.looks}
      selected={sheets.sheet}
      source={sheets.source}
      labelOf={outside ? exteriorSheetLabel : null}
      lockOf={sheets.lockOf}
      loading={loading}
      project={project}
      unitId={unitId}
      unitLabel={label}
      onNotice={onNotice}
      onSelect={(name) => {
        sheets.setSheet(name);
        if (name) onFlyToSheet?.(name);
      }}
      revealSelected
      onLook={sheets.onLook}
      onReset={sheets.onReset}
      absent={absent}
      fix={null}
      /* Вида, чью правку установка не положит, у листа нет. */
      /* Взятому наложению — только тон: ровная заливка стёрла бы рисунок. */
      without={sheets.caps.fill && !overlay ? undefined : NO_FILL}
      renderExtra={({ sheet, title }) => (
        <ServerSheetExtras
          key={`extra:${sheet.name}`}
          title={title}
          edit={sheets.edits[sheet.name]}
          caps={
            overlay
              ? { ...sheets.caps, finish: false, effects: false }
              : sheets.caps
          }
          reason={overlay ? OVERLAY_TONE_REASON : ""}
          onFit={(fit) =>
            sheets.onFit(sheet.name, fit, `${title}: ${tr("Подгонка")}`)
          }
          onFinish={(patch) =>
            sheets.onFinish(sheet.name, patch, `${title}: ${tr("Отделка")}`)
          }
          onEffect={(effect, text) => sheets.onEffect(sheet.name, effect, text)}
          onHidden={(hidden) =>
            sheets.onHidden(
              sheet.name,
              hidden,
              `${title}: ${hidden ? tr("Убрать лист") : tr("Вернуть лист")}`,
            )
          }
          onNotice={onNotice}
        />
      )}
      intro={SHEETS_INTRO}
      studio={!sheets.pictureBlocked}
      renderPicture={({ sheet, look, title }) => {
        const clear = () =>
          sheets.onPicture(sheet.name, null, `${title}: ${tr("Как в игре")}`);
        if (sheets.pictureBlocked)
          return look?.mode === "picture" ? (
            <ServerSheetBlockedPicture
              key={`picture:${sheet.name}`}
              title={title}
              asset={look.picture.asset}
              reason={OUTSIDE_PICTURE_REASON}
              onClear={clear}
            />
          ) : null;
        return (
          <ServerSheetPicture
            key={`picture:${sheet.name}`}
            title={title}
            look={look}
            places={
              sheets.caps.islands && look?.mode === "picture"
                ? {
                    ...sheets.places,
                    placing: sheets.placing,
                    chosen: sheets.edits[sheet.name]?.islands?.length || 0,
                    onPlacing: (on) =>
                      sheets.onPlacing(on, `${title}: ${tr("Места картинки")}`),
                  }
                : null
            }
            onPicture={(saved) =>
              sheets.onPicture(
                sheet.name,
                saved.asset,
                `${title}: ${tr("Своя картинка")}`,
              )
            }
            onClear={clear}
            onNotice={onNotice}
          />
        );
      }}
    />
  );
}
