/*
 * Рамка кадра игры: ровно по пропорции кадра, вписанная в место, которое дал редактор (`docs/fx-scenes.md`). Кадр не растягивается:
 * холст другой пропорции растянул бы и фон, и частицы, и они разошлись бы с опорами сцены.
 */
import { useEffect, useRef, useState } from "react";

/**
 * @param {object} options
 * @param {boolean} options.ready — кадр на экране (пока его нет, мерить нечего)
 * @param {number} options.aspect — ширина / высота кадра
 * @param {"contain"|"cover"} [options.fit] — `contain` — кадр целиком с полями; `cover` — кадр на всё место, лишнее по краям
 *   срезает место (трассеры и попадания V1: сцена во весь кадр каркаса, без карточки 16:9 внутри)
 * @returns {{ boxRef: object, size: { width: number, height: number } }} `boxRef` — на внешний блок, `size` — размер рамки в CSS-пикселях
 */
/** Рамка кадра пропорции `aspect` в месте `width × height`: `contain` — целиком внутри, `cover` — на всё место (больше него по одной стороне). */
export function fitFrame(width, height, aspect, fit = "contain") {
  const fitted = fit === "cover" ? Math.max(width, height * aspect) : Math.min(width, height * aspect);
  return { width: Math.round(fitted), height: Math.round(fitted / aspect) };
}

/**
 * Место под рамку в CSS-пикселях раскладки, без `transform` предков (16.12.2026, «картинка в картинке» в витрине открытой карточки).
 * `getBoundingClientRect` отдаёт размер на экране, то есть уже умноженный на `scale` предков: кадр карусели, ставший текущим, ещё растёт из
 * `scale(0.93)` (`card-poster-motion.css`), галерея при открытии встаёт из `scale(0.985)`. Петля, поднятая в это время, запоминала рамку
 * на 1–7 % меньше кадра, а `ResizeObserver` о конце перехода не сообщает (раскладка не менялась) — живой кадр так и стоял уменьшенным поверх
 * постера во весь кадр. Размер раскладки от `transform` не зависит. Нет раскладки (jsdom) — размер на экране, как раньше.
 */
export function layoutBoxSize(box) {
  const width = box.offsetWidth;
  const height = box.offsetHeight;
  if (width > 0 && height > 0) return { width, height };
  const rect = box.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

export function useFrameBox({ ready, aspect, fit = "contain" }) {
  const boxRef = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const box = boxRef.current;
    if (!ready || !box || typeof ResizeObserver === "undefined") return undefined;
    const measure = () => {
      const { width, height } = layoutBoxSize(box);
      if (!width || !height) return;
      setSize(fitFrame(width, height, aspect, fit));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [ready, aspect, fit]);
  return { boxRef, size };
}
