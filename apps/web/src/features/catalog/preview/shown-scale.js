import { useLayoutEffect, useState } from "react";

/*
 * Резкость холстов предпросмотра HUD (14.12.2026, жалоба владельца: прицел, мини-карта и большая карта мутнее остальных видов).
 *
 * Виды «Как в игре» (`MinimapGfxLive`, `ReticleGfxLive`) и «Анимация» прицела (`ReticleLoopView`) рисовали холст постоянного размера: сцена 1280 × 720 или
 * 191 × 136 × 4, умноженная на округлённую плотность экрана (`Math.round(devicePixelRatio)`: 1,25 → 1), а сетка прицела — 960 × 540. CSS растягивает холст на кадр
 * окна или карточки: на 2560 при 100 % кадр — ~1860 пикселей, и прицел шириной в 20 точек сцены браузер дотягивал в 1,45 раза, на 1,25 — до 1,9 раза.
 * Векторный прицел и полосы при этом мылились, хотя рисуются из файла автора без потерь.
 *
 * Здесь — во сколько раз холст должен быть крупнее сцены, чтобы на пиксель монитора приходилась хотя бы одна точка холста: ширина кадра на экране × настоящая
 * плотность (без округления) / ширина сцены, не меньше прежнего `min` и не больше потолка `MAX_BACKING_WIDTH` (память холста).
 */

/** Потолок ширины холста в точках: 2560 × 1,25 с запасом; холст 3200 × 1800 — 23 МБ. */
export const MAX_BACKING_WIDTH = 3200;

/** Плотность экрана как есть (1,25, 1,5, 1,75), от 1 до 3. */
export const screenRatio = () => Math.min(3, Math.max(1, Number(globalThis.devicePixelRatio) || 1));

/**
 * Масштаб холста к сцене шириной `baseWidth`: кадр на экране `cssWidth` css px при плотности `ratio`. `min` — нижний масштаб (прежний размер холста), `step` — шаг
 * округления вверх (0 — без округления): холсту, у которого пересборка дорогая (картинки состояний прицела), не надо пересобираться на каждый пиксель окна.
 */
export function backingScale(cssWidth, ratio, baseWidth, { min = 1, step = 0 } = {}) {
  const base = Math.max(1, Number(baseWidth) || 1);
  const shown = Math.max(0, Number(cssWidth) || 0) * Math.min(3, Math.max(1, Number(ratio) || 1));
  const top = Math.max(min, MAX_BACKING_WIDTH / base);
  let scale = Math.max(min, shown / base);
  if (step > 0) scale = Math.ceil(scale / step - 1e-9) * step;
  return Math.min(top, scale);
}

/** Размер холста для сцены `scene` ({ width, height }) в масштабе `scale`. */
export const backingSize = (scene, scale) => ({
  width: Math.max(1, Math.round(scene.width * scale)),
  height: Math.max(1, Math.round(scene.height * scale)),
});

/**
 * Следит за шириной элемента на экране: `onWidth(css px)` при первом замере и при каждой смене (ResizeObserver). Ответ — функция отписки.
 * Без ResizeObserver (тесты jsdom) — один замер.
 */
export function watchShownWidth(element, onWidth) {
  if (!element) return () => {};
  let last = -1;
  const read = () => {
    const width = element.getBoundingClientRect?.().width || element.clientWidth || 0;
    if (width !== last) {
      last = width;
      onWidth(width);
    }
  };
  read();
  if (typeof ResizeObserver === "undefined") return () => {};
  const observer = new ResizeObserver(read);
  observer.observe(element);
  return () => observer.disconnect();
}

/** Ширина элемента `ref` на экране в css px (0 — ещё не измерен). */
export function useShownWidth(ref) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => watchShownWidth(ref.current, setWidth), [ref]);
  return width;
}
