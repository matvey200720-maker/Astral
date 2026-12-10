import { useCallback, useEffect, useRef } from "react";

/*
 * Плашка лаунчеров и тост действий (кадр приёмки 27.11.2026, окно 1180×760): тост стоит по центру снизу, а на окне уже примерно 1360 пикселей он
 * доходит до правого угла, где стоит плашка. Тост бывает коротким («мало места», ~45 px) и высоким (с кнопкой «Закрыть зависшую GTA V» — 200 px и
 * больше на длинных языках), поэтому подъём плашки на фиксированные 190 px то мал, то велик. Здесь он считается по настоящему тосту: плашка встаёт над
 * ним и следует за его высотой; не пересекаются по ширине — остаётся на своём месте. CSS (`launcher-path-notice.css`) держит запасное число, пока
 * замер не пришёл.
 */

export const LIFT_PROPERTY = "--launcher-path-lift";
/** Зазор между тостом и плашкой. */
export const TOAST_GAP = 12;
/** Обычное место плашки у нижнего края (то же, что `inset-block-end` в css). */
export const PLAQUE_REST = 20;

/**
 * На сколько пикселей от нижнего края поднять плашку, чтобы она стояла над тостом.
 *
 * `toast` — `{ left, right, offset, height }` (расстояние от нижнего края окна и высота), `plaque` — `{ left, right }`. Не пересекаются по ширине
 * (с зазором) — плашка остаётся на месте (`PLAQUE_REST`).
 */
export function liftAboveToast(toast, plaque) {
  if (!toast || !plaque) return PLAQUE_REST;
  const apart =
    toast.right + TOAST_GAP <= plaque.left ||
    toast.left - TOAST_GAP >= plaque.right;
  if (apart) return PLAQUE_REST;
  return Math.max(
    PLAQUE_REST,
    Math.ceil(toast.offset + toast.height + TOAST_GAP),
  );
}

const isToast = (node) => node?.classList?.contains("desktop-action-toast");

/** Замер: плашка `node` в слое оверлеев, тост — её сосед по слою. Подъём пишется в её стиль; тоста нет — стиль чист. */
export function measureToastLift(node) {
  const host = node.parentElement;
  const toast = host && [...host.children].find(isToast);
  if (!toast) {
    node.style.removeProperty(LIFT_PROPERTY);
    return null;
  }
  const toastBox = toast.getBoundingClientRect();
  const plaqueBox = node.getBoundingClientRect();
  /* Нижний отступ тоста — из его стиля (`bottom`), а не из окна: во время появления тост сдвинут анимацией. */
  const offset = Number.parseFloat(getComputedStyle(toast).bottom);
  const lift = liftAboveToast(
    {
      left: toastBox.left,
      right: toastBox.right,
      offset: Number.isFinite(offset) ? offset : 0,
      height: toast.offsetHeight,
    },
    { left: plaqueBox.left, right: plaqueBox.right },
  );
  node.style.setProperty(LIFT_PROPERTY, `${lift}px`);
  return lift;
}

/** Следит за тостом рядом с плашкой: появился, ушёл, изменил высоту, окно сменило ширину. Возвращает «перестать следить». */
export function watchToastLift(node) {
  const host = node.parentElement;
  if (!host) return () => {};
  let resizeWatch = null;
  let watched = null;
  const follow = () => {
    const toast = [...host.children].find(isToast) || null;
    if (toast !== watched) {
      resizeWatch?.disconnect();
      watched = toast;
      if (toast && typeof ResizeObserver === "function") {
        resizeWatch = new ResizeObserver(() => measureToastLift(node));
        resizeWatch.observe(toast);
      }
    }
    measureToastLift(node);
  };
  const hostWatch =
    typeof MutationObserver === "function"
      ? new MutationObserver(follow)
      : null;
  hostWatch?.observe(host, { childList: true });
  window.addEventListener("resize", follow);
  follow();
  return () => {
    hostWatch?.disconnect();
    resizeWatch?.disconnect();
    window.removeEventListener("resize", follow);
    node.style.removeProperty(LIFT_PROPERTY);
  };
}

/** Ссылка-функция для плашки: пока она на экране, её подъём следует за тостом. */
export function useToastLift() {
  const stop = useRef(null);
  useEffect(() => () => stop.current?.(), []);
  return useCallback((node) => {
    stop.current?.();
    stop.current = node ? watchToastLift(node) : null;
  }, []);
}
