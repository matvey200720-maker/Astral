import { MODEL_POSE_LIMITS } from "@modovik/gun-studio";
import SegmentedControl from "../../../../ui/SegmentedControl.jsx";
import Slider from "../../../../ui/Slider.jsx";
import SwitchLine from "../../../../ui/SwitchLine.jsx";
import { tr, useTr } from "../../../../../locales/ui.js";
import { trKey } from "../gun-copy.js";

/*
 * Поза своей модели на стволе (задача 4 владельца 07.12.2026): ручки в кадре и те же числа в панели.
 *
 * «Ручки в кадре» — что делают стрелки у выбранной модели (`gun-decoration-gizmo.js`): двигать, вращать, менять размер.
 * «Приклеивать к поверхности» включено — модель стоит на точке ствола (щелчок, перетаскивание и стрелки ставят её на
 * поверхность); выключено — свободная установка: сдвиг от точки по осям ствола, так прицел встаёт над планкой.
 * Поворот вокруг точки — общий ползунок «Поворот» украшения, здесь — наклон и крен.
 */

export const GIZMO_MODES = Object.freeze([
  Object.freeze({ value: "translate", label: trKey("Двигать") }),
  Object.freeze({ value: "rotate", label: trKey("Вращать") }),
  Object.freeze({ value: "scale", label: trKey("Размер") }),
]);

const OFFSET_AXES = Object.freeze([
  Object.freeze({ axis: "x", label: trKey("Сдвиг вдоль ствола") }),
  Object.freeze({ axis: "y", label: trKey("Сдвиг вверх") }),
  Object.freeze({ axis: "z", label: trKey("Сдвиг вбок") }),
]);

/**
 * @param {object} props
 * @param {object} props.selected поставленная своя модель (`kind: "model"`)
 * @param {string} props.gizmoMode `translate` | `rotate` | `scale`
 * @param {(mode: string) => void} props.onGizmoMode
 * @param {(id: string, patch: object) => void} props.onPatch
 */
export default function GunModelPoseControls({
  selected,
  gizmoMode,
  onGizmoMode,
  onPatch,
}) {
  useTr();
  const { angle, offset } = MODEL_POSE_LIMITS;
  const patch = (value) => onPatch?.(selected.id, value);
  return (
    <>
      <SegmentedControl
        label={tr("Ручки в кадре")}
        size="sm"
        options={GIZMO_MODES.map((mode) => ({
          value: mode.value,
          label: tr(mode.label),
        }))}
        value={gizmoMode}
        onChange={onGizmoMode}
      />
      <SwitchLine
        label={tr("Приклеивать к поверхности")}
        hint={
          selected.stick
            ? tr(
                "Модель стоит на стволе: щелчок, перетаскивание и стрелки ставят её на поверхность.",
              )
            : tr(
                "Свободно: модель можно поднять над стволом — стрелками в кадре или сдвигом ниже.",
              )
        }
        checked={selected.stick}
        onChange={(stick) => patch({ stick })}
      />
      <Slider
        label={tr("Наклон")}
        value={selected.tilt}
        min={angle.min}
        max={angle.max}
        unit="°"
        editable
        onChange={(tilt) => patch({ tilt })}
      />
      <Slider
        label={tr("Крен")}
        value={selected.roll}
        min={angle.min}
        max={angle.max}
        unit="°"
        editable
        onChange={(roll) => patch({ roll })}
      />
      {!selected.stick &&
        OFFSET_AXES.map(({ axis, label }) => (
          <Slider
            key={axis}
            label={tr(label)}
            value={selected.offset[axis]}
            min={offset.min}
            max={offset.max}
            step={0.5}
            unit={tr(" мм")}
            editable
            onChange={(value) =>
              patch({ offset: { ...selected.offset, [axis]: value } })
            }
          />
        ))}
    </>
  );
}
