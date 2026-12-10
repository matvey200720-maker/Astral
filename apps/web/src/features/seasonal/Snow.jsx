import { useEffect, useRef } from "react";
import { useAttentionAllows } from "../../attention.js";
import {
  motionEnabled,
  systemPrefersReducedMotion,
  useMotionEnabled,
} from "../../motion-preference.js";
import { useSeason } from "./season.js";
import { LAYERS } from "./snow-engine.js";
import { openSnowfall } from "./snow-thread.js";

// Падающий снег v3: холст с тремя слоями глубины (`snow-engine.js`). Не идёт, когда выключен «Снег»; когда окно не в фокусе, скрыто, идёт
// игра или перегрев, встаёт на паузу (`useAttentionAllows("decor")`, кадр остаётся на месте). Выключено движение (своя настройка окна
// или просьба системы «меньше движения») — снег не падает, а лежит в воздухе лёгким статичным кадром. Рисует его свой поток
// (`snow-thread.js`, 08.12): главный поток окна снегом не занят.
export const SNOW_LAYERS = LAYERS.map((layer) => layer.name);

export function useSnowing() {
  const season = useSeason();
  const motion = useMotionEnabled();
  const attentive = useAttentionAllows("decor");
  return {
    snowing: season.on && season.snow,
    still: !motion || systemPrefersReducedMotion(),
    paused: !attentive,
  };
}

// `single` — один холст на всё окно или страницу (экраны каталога, «Загрузки»): плотность чуть ниже, чем в небольшом окне, чтобы
// между карточками было видно воздух, а не метель. Остальные — в окнах календаря и открытки, где пространство меньше и снег гуще.
export default function Snow({
  className = "",
  single = false,
  layers = null,
  density = null,
}) {
  const { snowing, still, paused } = useSnowing();
  const box = useRef(null);
  const canvas = useRef(null);
  const fall = useRef(null);

  useEffect(() => {
    const element = canvas.current;
    const owner = box.current;
    if (!snowing || !element || !owner) return undefined;
    // нет холста 2D (тесты без графики) — окно живёт и без снега
    if (typeof globalThis.CanvasRenderingContext2D === "undefined")
      return undefined;
    const snowfall = openSnowfall(element, {
      density: density ?? (single ? 0.85 : 1.15),
      seed: single ? (layers ? 11 + layers.length : 11) : 29,
      layers,
    });
    if (!snowfall) return undefined;
    fall.current = snowfall;
    const measure = () => {
      const rect = owner.getBoundingClientRect();
      snowfall.resize(rect.width, rect.height);
    };
    snowfall.still(!motionEnabled() || systemPrefersReducedMotion());
    measure();
    const watcher =
      typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    watcher?.observe(owner);
    return () => {
      watcher?.disconnect();
      snowfall.destroy();
      fall.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snowing, single, density, layers?.join()]);

  useEffect(() => {
    fall.current?.still(still);
    fall.current?.play(!still && !paused);
  }, [still, paused, snowing]);

  if (!snowing) return null;
  return (
    <div
      ref={box}
      className={`xmas-snow ${paused ? "is-paused" : ""} ${still ? "is-still" : ""} ${className}`
        .replace(/\s+/g, " ")
        .trim()}
      aria-hidden="true"
    >
      <canvas ref={canvas} />
    </div>
  );
}
