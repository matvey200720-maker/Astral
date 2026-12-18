// Единственный выключатель движения — явный `?motion=off` в адресе окна: main.js
// ставит data-motion="off" на <html>. Системную настройку уменьшения движения
// не читаем намеренно (решение владельца 14.10.2026): в Windows её снимают у
// многих игроков, и окно стояло мёртвым. Значение читаем заново на каждый вызов.

const ATTRIBUTE_PATH = ["documentElement", "dataset", "motion"];

export function motionOff(doc = globalThis.document) {
  return ATTRIBUTE_PATH.reduce((node, key) => node?.[key], doc) === "off";
}

// Кадры по сетке времени: бегущему окну хватает 20–30 кадров в секунду, а requestAnimationFrame без паузы будит страницу на каждый показ
// монитора (60–144 в секунду), и видеопроцесс рисует лишнее. Следующий вызов — на ближайшем узле сетки с шагом ms, таймером чуть раньше узла
// и затем по кадру показа. Узлы общие: холст и кольцо хода, которым нужен один и тот же шаг, просят кадр в один и тот же показ.
const LEAD_MS = 5;

export function paced(ms, run) {
  let [timer, frame] = [0, 0];
  const ask = () => {
    timer = 0;
    frame = requestAnimationFrame((now) => {
      frame = 0;
      run(now);
    });
  };
  const now = performance.now();
  const wait = Math.ceil((now + 2) / ms) * ms - now - LEAD_MS;
  if (wait > 4) timer = window.setTimeout(ask, wait);
  else ask();
  return () => {
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}
