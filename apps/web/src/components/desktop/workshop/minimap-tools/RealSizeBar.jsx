import MenuButton from "../../../ui/MenuButton.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import {
  minimapWithMonitor,
  minimapWithoutMonitor,
} from "../../../../features/workshop/game-screen/minimap-viewport.js";
import { tr, useTr } from "../../../../locales/ui.js";
import { REAL_VIEW_RESOLUTIONS, realViewSizeText } from "./real-size.js";

/*
 * Органы кадра для вида «1:1 в игре» (09.12.2026): переключатель «Крупно / 1:1 в игре» и выбор разрешения экрана игры.
 *
 * Разрешение берётся из настроек игры, если Astral их прочитал (`screenInfo`), иначе человек выбирает его здесь: четыре ходовых — в меню,
 * своё число и необычный формат — в «Положении карты» (`ResolutionControls`). Выбор пишется в проект тем же шагом истории и теми же полями
 * (`targetViewport.monitor`), что и там, поэтому оба места показывают одно и то же.
 */

/** «Крупно» — радар во весь кадр, чтобы править; «1:1 в игре» — экран игры в настоящих пикселях. */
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
          label: tr("1:1 в игре"),
          title: tr(
            "Экран игры в настоящих пикселях: радар, значки и цифры такого размера, как в игре",
          ),
        },
      ]}
    />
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
  return (
    <MenuButton
      label={current ? realViewSizeText(current) : tr("Выбрать разрешение")}
      ariaLabel={tr("Разрешение игры")}
      title={tr(
        "Разрешение экрана игры: из настроек игры, если они прочитаны, иначе выбранное",
      )}
      value={currentId}
      onSelect={pick}
      options={options}
    />
  );
}
