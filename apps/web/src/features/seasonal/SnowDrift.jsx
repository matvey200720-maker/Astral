import { useLayoutEffect, useRef, useState } from "react";
import { seedOf, snowDriftShape } from "./snow-kit.js";

// Сугроб снизу внутри баннера или панели. Рамка `.xmas-snowdrift` лежит у нижнего края блока (position: absolute) и выпущена
// на 8 px за боковые края: блок режет лишнее своим скруглением (overflow: hidden), а при растяжении окна сугроб, который на
// кадр отстал от ширины, всё равно доходит до самых краёв. Ширину снимает сама рамка (offsetWidth, без transform), а не
// родитель: у календаря родитель — внутренняя часть окна на 46 px уже, а сугроб лежит от края до края окна. Путь строится под
// точную ширину. Блёстки — два отдельных svg: мерцает opacity слоя, перерисовки нет.
// `clip` — сугроб в блоке, у которого нет своего overflow: hidden («Каталог 2.0»: панель описания в карточке мода): рамка
// ложится строго по границам блока (без выпуска) и режет углы скруглением блока сама.
const star = ({ cx, cy, g }) => {
  const k = Math.round(g * 28) / 100;
  return `M${cx} ${cy - g}L${cx + k} ${cy - k}L${cx + g} ${cy}L${cx + k} ${cy + k}L${cx} ${cy + g}L${cx - k} ${cy + k}L${cx - g} ${cy}L${cx - k} ${cy - k}Z`;
};

export default function SnowDrift({
  seed = "drift",
  height = 30,
  clip = false,
}) {
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  const [radius, setRadius] = useState(0);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const measure = () => {
      setWidth(Math.round(element.offsetWidth));
      if (!clip || !element.parentElement) return;
      const owner = getComputedStyle(element.parentElement);
      // Рамка лежит внутри границы блока: скругление её внутреннего края на толщину границы меньше.
      const inner =
        (parseFloat(owner.borderBottomLeftRadius) || 0) -
        (parseFloat(owner.borderBottomWidth) || 0);
      setRadius(Math.max(0, Math.round(inner * 10) / 10));
    };
    measure();
    if (typeof ResizeObserver !== "function") return undefined;
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [clip]);

  const shape =
    width > 24
      ? snowDriftShape({ w: width, h: height, seed: seedOf(seed) })
      : null;
  const frame = shape && {
    width,
    height: shape.height,
    viewBox: `0 0 ${width} ${shape.height}`,
  };
  return (
    <div
      className={`xmas-snowdrift${clip ? " is-clipped" : ""}`}
      ref={box}
      style={{
        ...(shape ? { height: shape.height } : null),
        ...(clip ? { borderRadius: `0 0 ${radius}px ${radius}px` } : null),
      }}
      aria-hidden="true"
    >
      {shape && (
        <>
          <svg className="xs-drift-body" {...frame}>
            <path d={shape.back} fill="url(#xs-drift-back)" />
            <path d={shape.mid} fill="url(#xs-drift-mid)" />
            <path
              d={shape.midRim}
              fill="none"
              stroke="#fff"
              strokeWidth="1"
              opacity=".5"
            />
            <path d={shape.front} fill="url(#xs-drift)" />
            <path
              d={shape.rim}
              fill="none"
              stroke="#fff"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity=".95"
            />
            {shape.dots.map((dot) => (
              <circle
                cx={dot.cx}
                cy={dot.cy}
                r={dot.r}
                fill="#fff"
                opacity=".8"
                key={`${dot.cx}:${dot.cy}`}
              />
            ))}
          </svg>
          {[0, 1].map((half) => (
            <svg
              className={`xs-glint ${half ? "is-b" : "is-a"}`}
              {...frame}
              key={half}
            >
              {shape.glints
                .filter((_, index) => index % 2 === half)
                .map((glint) => (
                  <path
                    d={star(glint)}
                    fill="#fff"
                    key={`${glint.cx}:${glint.cy}`}
                  />
                ))}
            </svg>
          ))}
        </>
      )}
    </div>
  );
}
