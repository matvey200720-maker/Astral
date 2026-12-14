import ScreenPill from "../../../../features/workshop/game-screen/ScreenPill.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import { StageNote } from "../../../ui/StageOverlay.jsx";
import { minimapGameResolution } from "@modovik/minimap-contract/game-pixels";
import {
  minimapWithMonitor,
  minimapWithoutMonitor,
} from "../../../../features/workshop/game-screen/minimap-viewport.js";
import { tr, useTr, useUiLanguage } from "../../../../locales/ui.js";
import {
  REAL_VIEW_RESOLUTIONS,
  largeViewZoomText,
  realViewSizeText,
} from "./real-size.js";

/*
 * Органы кадра экрана игры (09.12.2026, с 12.12.2026 — весь экран): переключатель «Крупно / Экран игры» и выбор разрешения экрана игры.
 *
 * Разрешение берётся из настроек игры, если Astral их прочитал (`screenInfo`), иначе человек выбирает его здесь: четыре ходовых — в меню,
 * своё число и необычный формат — в «Положении карты» (`ResolutionControls`). Выбор пишется в проект тем же шагом истории и теми же полями
 * (`targetViewport.monitor`), что и там, поэтому оба места показывают одно и то же.
 */

/** «Крупно» — радар во весь кадр, чтобы править; «Экран игры» — весь экран игры целиком, как в игре при выбранном разрешении. */
export function RealSizeSwitch({ real, onChange }) {
  useTr();
  return (
    <SegmentedControl
      className="mmc-real-switch"
      label={tr("Вид кадра")}
      size="sm"
      value={real ? "real" : "large"}
      onChange={(value) => onChange(value === "real")}
      options={[
        {
          value: "large",
          label: tr("Крупно"),
          title: tr("Радар во весь кадр: удобно править"),
        },
        {
          value: "real",
          label: tr("Экран игры"),
          title: tr(
            "Весь экран игры целиком: всё на тех же местах и занимает ту же долю экрана, что в игре",
          ),
        },
      ]}
    />
  );
}

/**
 * Подпись кадра «Крупно» (замечание владельца к альфе 154, 10.12.2026): «×3,8 к игре при 1920×1080» — это та же картинка, что
 * в игре, увеличенная, а не другая раскладка. `zoom` — `useLargeZoom`; разрешение — прочитанное из игры или указанное человеком,
 * иначе 1920 × 1080 с пометкой «разрешение не прочитано».
 */
export function LargeZoomNote({ zoom, screenInfo }) {
  useTr();
  const language = useUiLanguage();
  const known = Number(screenInfo?.width) > 0 && Number(screenInfo?.height) > 0;
  const size = realViewSizeText(
    minimapGameResolution({
      width: screenInfo?.width,
      height: screenInfo?.height,
    }),
  );
  return (
    <StageNote>
      {tr(
        known
          ? "×{0} к игре при {1}"
          : "×{0} к игре при {1} — разрешение не прочитано",
      )
        .replace("{0}", largeViewZoomText(zoom, language))
        .replace("{1}", size)}
    </StageNote>
  );
}

export function RealResolutionMenu({ config, commit, screenInfo }) {
  useTr();
  const monitor = config.targetViewport?.monitor ?? null;
  const known = screenInfo?.width > 0 && screenInfo?.height > 0;
  const current = known
    ? { width: screenInfo.width, height: screenInfo.height }
    : null;
  const currentId = current ? `${current.width}x${current.height}` : "";
  const listed = REAL_VIEW_RESOLUTIONS.some((item) => item.id === currentId);
  const pick = (value) => {
    if (value === "game") {
      commit(
        minimapWithoutMonitor(config),
        tr("Разрешение игры: как в игре"),
        "targetViewport",
      );
      return;
    }
    const preset = REAL_VIEW_RESOLUTIONS.find((item) => item.id === value);
    if (!preset) return;
    commit(
      minimapWithMonitor(config, preset, preset.form, {
        inset: screenInfo?.inset,
      }),
      `${tr("Разрешение игры")}: ${realViewSizeText(preset)}, ${preset.form}`,
      "targetViewport",
    );
  };
  const options = REAL_VIEW_RESOLUTIONS.map((item) => ({
    value: item.id,
    label: realViewSizeText(item),
  }));
  /* Своё число, найденное в игре или введённое в «Положении карты», стоит отдельной отмеченной строкой. */
  if (current && !listed)
    options.push({ value: currentId, label: realViewSizeText(current) });
  if (monitor)
    options.push({
      value: "game",
      label: tr("Как в игре"),
      title: tr("Вернуть разрешение из настроек игры"),
    });
  /* Та же плашка, что у строки «Экран игры» (`GameScreenLine`): одна на все редакторы, в строке над кадром сворачивается сама. */
  const shownForm =
    current && screenInfo?.known
      ? screenInfo.form
      : (REAL_VIEW_RESOLUTIONS.find((item) => item.id === currentId)?.form ??
        null);
  return (
    <ScreenPill
      resolution={
        current ? realViewSizeText(current) : tr("Выбрать разрешение")
      }
      form={current ? shownForm : null}
      summary={tr("Разрешение игры")}
      title={tr(
        "Разрешение экрана игры: из настроек игры, если они прочитаны, иначе выбранное",
      )}
      value={currentId}
      onSelect={pick}
      options={options}
    />
  );
}
