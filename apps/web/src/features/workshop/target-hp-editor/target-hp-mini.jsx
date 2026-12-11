/*
 * Мини-рисунок метки HP для плиток «Вид» (V1 мастерской, только альфа): та же полоска, что встаёт в файл игры и рисуется в кадре
 * (`TargetHealthBar`), но одна, без игрока и ника, в окне вокруг неё. Белое HP, броня #2F5C73, чёрная рамка — как в игре; у видов с цифрами
 * — цифры шрифтом окна (шрифты игры плитке не нужны: `fonts = null`, как у обложки). Один `<svg>` без картинок, дёшево даже ×4.
 */
import { memo } from "react";
import {
  TARGET_HP_DEFAULTS,
  normalizeTargetHealth,
  targetHealthLayout,
} from "@modovik/reticle-contract";
import { TargetHealthBar } from "./target-hp-art.jsx";

/* Образец: полное HP и полная броня — видна и полоса брони, а у «Одной цифры» — 200. */
const SAMPLE = Object.freeze({ health: 100, armour: 100, armoured: true });
/* Окно рисунка в точках метки: ширина полоски — 55, цифр — меньше; высота с запасом под цифры в полоске. */
const WINDOW_WIDTH = 72;
const WINDOW_HEIGHT = 24;

/* Середина рисунка по высоте: у полоски — середина её рамки, у цифр — середина их поля. */
function centreOf(layout) {
  if (layout.single) return layout.digits.y + layout.digits.height / 2;
  const back = layout.armoured.backs[0];
  return back.y + back.height / 2;
}

function TargetHealthMiniView({ view, config: given = null, className = "" }) {
  const config = normalizeTargetHealth({
    ...TARGET_HP_DEFAULTS,
    ...(given || {}),
    view,
  });
  const layout = targetHealthLayout(config);
  const { place } = layout;
  const centre = place.y + centreOf(layout) * place.scale;
  return (
    <svg
      className={`target-hp-mini ${className}`.trim()}
      viewBox={`${-WINDOW_WIDTH / 2} ${centre - WINDOW_HEIGHT / 2} ${WINDOW_WIDTH} ${WINDOW_HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <TargetHealthBar
        config={config}
        layout={layout}
        sample={SAMPLE}
        fonts={null}
      />
    </svg>
  );
}

/** Мини-рисунок вида полоски: `view` — `bar`, `digits`, `total`, `bar-digits`; `config` — цвета и шрифт, если нужны свои. */
export const TargetHealthMini = memo(TargetHealthMiniView);
