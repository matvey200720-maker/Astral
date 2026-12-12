/*
 * Тяжёлое — после жеста палитры (12.12.2026, «когда выбираю цвет, редактор лагает»). Плитки выбора эффекта и вида
 * перерисовываются движком частиц и сжимаются в PNG — десятки миллисекунд каждая; живьём цвет нужен кадру, а не
 * списку картинок. Пока палитру водят, здесь остаётся значение, которое было до жеста; отпустили — догоняет.
 */
import { useEffect, useReducer, useRef, useSyncExternalStore } from "react";
import { colorGestureId, subscribeColorGesture } from "./color-gesture.js";

const dragging = () => colorGestureId() !== 0;

export function useColorSettled(value) {
  const held = useSyncExternalStore(subscribeColorGesture, dragging);
  const settled = useRef(value);
  if (!held) settled.current = value;
  return settled.current;
}

/*
 * Живой предпросмотр тяжёлой сцены — не на каждый кадр жеста, а раз в `interval` мс (12.12.2026). Кадр эффектов
 * попадания при каждой новой работе заново собирает клоны частиц всех зон — десятки миллисекунд; палитру водят
 * 60 раз в секунду, и сцена не успевала бы ни рисовать, ни слушать мышь. Вне жеста значение проходит как есть,
 * отпустили — сразу последнее.
 */
export function useColorPaced(value, interval = 120) {
  const held = useSyncExternalStore(subscribeColorGesture, dragging);
  const shown = useRef(value);
  const stamp = useRef(0);
  const [, bump] = useReducer((count) => count + 1, 0);
  if (!held) shown.current = value;
  useEffect(() => {
    if (!held || shown.current === value) return undefined;
    const apply = () => {
      stamp.current = Date.now();
      shown.current = value;
      bump();
    };
    const wait = interval - (Date.now() - stamp.current);
    if (wait <= 0) {
      apply();
      return undefined;
    }
    const timer = setTimeout(apply, wait);
    return () => clearTimeout(timer);
  }, [held, value, interval]);
  return held ? shown.current : value;
}
