import { useMemo } from "react";
import { minimapIconSizeUnits } from "@modovik/minimap-contract";
import {
  minimapGamePixels,
  minimapGamePixelsTable,
  minimapGameResolution,
} from "@modovik/minimap-contract/game-pixels";
import { StageNote } from "../../../ui/StageOverlay.jsx";
import { tr } from "../../../../locales/ui.js";

/*
 * «Сколько это в игре» (09.12.2026, владелец: на GTA 5 RP значки и цифры HP «очень маленькие», а в мастерской нормальные).
 *
 * Радар-вкладки показывают радар крупным планом, и 15 единиц значка там — заметный квадрат. В игре кадр мини-карты — 0,15
 * ширины экрана (384 px на 2560 × 1440, 288 px на 1920 × 1080), единица редактора — около 1 px на 1440p и 0,75 px на 1080p.
 * Строки под кадром называют число, которое увидит игрок на его разрешении (`minimapGamePixels`), и говорят прямо, когда оно
 * мелкое. Доли и там и там одни и те же — окно не врёт, но глазу нужно число, а не доля.
 *
 * Разрешение — то, что человек указал («Разрешение игры») или прочитала игра; без него считаем 1920 × 1080 и говорим об этом.
 *
 * Ниже — те же значок и цифры на трёх ходовых экранах (1080p, 1440p, 2160p): у игрока другой монитор, чем у того, кто делает работу.
 * `here` — строки стоят в самом виде «1:1 в игре» (`RealSizeBar.jsx`), где разрешение выбирают в органах кадра, а не в «Положении карты».
 */

/* Высоты экранов, которые называет строка «на экранах …»: одна таблица контракта, три её строки. */
const TABLE_HEIGHTS = Object.freeze([1080, 1440, 2160]);

const fill = (text, ...values) =>
  values.reduce(
    (result, value, index) => result.replace(`{${index}}`, value),
    text,
  );

export default function GamePixelNotes({ config, screenInfo, here = false }) {
  const widgets = config?.layout?.widgets;
  const placement = config?.layout?.map;
  const numberSize = config?.effects?.numberSize;
  const screenWidth = screenInfo?.width;
  const screenHeight = screenInfo?.height;
  const resolution = useMemo(
    () => minimapGameResolution({ width: screenWidth, height: screenHeight }),
    [screenWidth, screenHeight],
  );
  const known = Boolean(screenWidth && screenHeight);
  const icons = ["healthIcon", "armorIcon"].filter(
    (id) => widgets?.[id]?.visible,
  );
  const hasNumbers = Boolean(
    widgets?.healthNumber?.visible || widgets?.armorNumber?.visible,
  );
  /* Мелкий из видимых значков решает: подпись предупреждает о худшем. */
  const iconUnits = icons.length
    ? Math.min(...icons.map((id) => minimapIconSizeUnits(widgets[id])))
    : null;
  const shown = useMemo(
    () =>
      minimapGamePixels({
        placement,
        resolution,
        aspect: known ? screenInfo?.aspect : undefined,
        inset: screenInfo?.inset,
        iconSize: iconUnits ?? undefined,
        numberSize,
      }),
    [
      placement,
      resolution,
      known,
      screenInfo?.aspect,
      screenInfo?.inset,
      iconUnits,
      numberSize,
    ],
  );
  /* Те же значок и цифры на 1080p, 1440p и 2160p: форма экрана у таблицы своя (16:9), положение карты — проекта. */
  const rows = useMemo(
    () =>
      minimapGamePixelsTable({
        placement,
        iconSize: iconUnits ?? undefined,
        numberSize,
      }).filter((row) => TABLE_HEIGHTS.includes(row.resolution.height)),
    [placement, iconUnits, numberSize],
  );
  if (!icons.length && !hasNumbers) return null;
  const sides = rows.map((row) => Math.round(row.icon.side));
  const digits = rows.map((row) => Math.round(row.digits.capHeight));
  const size = `${resolution.width}×${resolution.height}`;
  return (
    <>
      {icons.length ? (
        <StageNote tone={shown.icon.legible ? "" : "warning"}>
          {shown.icon.legible
            ? fill(
                tr("В игре на {0} значок — {1} px."),
                size,
                Math.round(shown.icon.side),
              )
            : fill(
                tr(
                  "В игре на {0} значок — {1} px: мелко, читается от {2} на ползунке.",
                ),
                size,
                Math.round(shown.icon.side),
                shown.icon.minUnits,
              )}
        </StageNote>
      ) : null}
      {hasNumbers ? (
        <StageNote tone={shown.digits.legible ? "" : "warning"}>
          {shown.digits.legible
            ? fill(
                tr("В игре на {0} цифры — {1} px высотой."),
                size,
                Math.round(shown.digits.capHeight),
              )
            : fill(
                tr(
                  "В игре на {0} цифры — {1} px высотой: мелко, читаются от {2} на ползунке.",
                ),
                size,
                Math.round(shown.digits.capHeight),
                shown.digits.minUnits,
              )}
        </StageNote>
      ) : null}
      <StageNote>
        {icons.length && hasNumbers
          ? fill(
              tr(
                "На экранах 1080p / 1440p / 2160p значок — {0} / {1} / {2} px, цифры — {3} / {4} / {5} px высотой.",
              ),
              ...sides,
              ...digits,
            )
          : icons.length
            ? fill(
                tr(
                  "На экранах 1080p / 1440p / 2160p значок — {0} / {1} / {2} px.",
                ),
                ...sides,
              )
            : fill(
                tr(
                  "На экранах 1080p / 1440p / 2160p цифры — {0} / {1} / {2} px высотой.",
                ),
                ...digits,
              )}
      </StageNote>
      {known ? null : (
        <StageNote tone="warning">
          {here
            ? tr(
                "Разрешение игры не прочитано: показываю 1920×1080. Выберите своё в органах кадра справа сверху.",
              )
            : tr(
                "Разрешение игры не прочитано: считаю для 1920×1080. Укажите своё в «Положении карты».",
              )}
        </StageNote>
      )}
    </>
  );
}
