import {
  MINIMAP_SCENE,
  minimapContourBandShape,
  minimapContourFrame,
  minimapContourFrameShare,
  minimapContourPlan,
  minimapContourTier,
  minimapContourTiers,
  minimapShapeOutlinePolygons,
  minimapUnitsToScene,
} from "@modovik/minimap-contract";
import { VITAL_BLINK_SECONDS } from "./minimap-tools/vital-icon-view.js";
import { DEMO_ARMOR_MAX, DEMO_HEALTH_MAX } from "./minimap-demo.js";

/*
 * Форма карты и полосы по её контуру в окне (07.12.2026, договор — `packages/minimap-contract/contour.js`).
 *
 * Окно не считает своих дуг: те же многоугольники, что компилятор кладёт кадрами в minimap.gfx
 * (`apps/desktop/src/minimap-contour.js`), и тот же кадр на этот запас (`minimapContourFrame`) — лента в окне
 * заполнена ровно настолько, насколько её заполнит игра. Цвет — ступень того же порога, мигание — те же 12 кадров.
 * Анимированные заливки идут вдоль прямой полосы, поэтому лента по контуру всегда ровного цвета ступени, как в игре.
 */

const pathOf = (contours) =>
  contours
    .filter((contour) => contour.length >= 3)
    .map((contour) => `M${contour.map(([x, y]) => `${x} ${y}`).join("L")}Z`)
    .join("");

const channelsOf = (hex) => {
  const value = /^#[0-9a-f]{6}$/i.test(String(hex || "")) ? hex : "#ffffff";
  return [1, 3, 5].map((start) =>
    Number.parseInt(value.slice(start, start + 2), 16),
  );
};

/** Цвет с прозрачностью в процентах — как `minimapColorWithOpacity` предпросмотра. */
const withOpacity = (hex, percent) =>
  `rgba(${channelsOf(hex).join(", ")}, ${Math.min(100, Math.max(0, Number(percent) || 0)) / 100})`;

/** Подложка вида игры — тёмный тон цвета полосы (как `minimapTrackColor` предпросмотра и `gameTrack` сборки). */
const gameTrack = (hex) =>
  `rgba(${channelsOf(hex)
    .map((channel) => Math.max(0, channel - 51))
    .join(", ")}, 0.5)`;

/**
 * Ленты HP и брони по контуру карты: слой сцены 191×136 поверх радара. `null` — структура не «По контуру карты»
 * (или HP отдельно от карты).
 */
export function MinimapContourBars({ config, demo, still = false }) {
  const plan = minimapContourPlan(config);
  if (!plan) return null;
  const { effects } = config;
  return (
    <svg
      className="mmc-contour"
      viewBox={`0 0 ${MINIMAP_SCENE.width} ${MINIMAP_SCENE.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      data-mode={plan.mode}
    >
      {plan.bands.map((band) => {
        const health = band.side === "health";
        const percent = Math.min(
          100,
          Math.max(
            0,
            health
              ? (demo.health / DEMO_HEALTH_MAX) * 100
              : (demo.armor / DEMO_ARMOR_MAX) * 100,
          ),
        );
        const tiers = minimapContourTiers(effects, band.side);
        const tier = minimapContourTier(tiers, percent);
        const frame = minimapContourFrame(percent);
        const share = minimapContourFrameShare(frame);
        const track =
          effects.trackMode === "custom"
            ? effects.trackOpacity > 0
              ? withOpacity(effects.trackColor, effects.trackOpacity)
              : null
            : gameTrack(tiers.colours.normal);
        const blinking = !still && tiers.blink && tier === "low";
        return (
          <g
            key={band.side}
            data-side={band.side}
            data-frame={frame}
            data-tier={tier}
          >
            {track && (
              <path
                d={pathOf(minimapContourBandShape(band, plan.thickness, 1))}
                fill={track}
                fillRule="evenodd"
              />
            )}
            {share > 0 && (
              <path
                className={blinking ? "mmc-vital-blink" : undefined}
                style={
                  blinking
                    ? { animationDuration: `${VITAL_BLINK_SECONDS}s` }
                    : undefined
                }
                d={pathOf(minimapContourBandShape(band, plan.thickness, share))}
                fill={withOpacity(tiers.colours[tier], effects.barOpacity)}
                fillRule="evenodd"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Обводка «Рамки» по форме карты: та же лента снаружи края формы, что уходит в minimap.gfx. */
export function MinimapShapeOutline({ shape, outline }) {
  const contours = minimapShapeOutlinePolygons(
    shape,
    minimapUnitsToScene(outline.width),
  );
  if (!contours.length) return null;
  return (
    <svg
      className="mmc-shape-outline"
      viewBox={`0 0 ${MINIMAP_SCENE.width} ${MINIMAP_SCENE.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={pathOf(contours)}
        fill={withOpacity(outline.color, outline.opacity)}
        fillRule="evenodd"
      />
    </svg>
  );
}
