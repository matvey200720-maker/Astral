/*
 * Жест палитры (12.12.2026, «когда выбираю цвет, редактор лагает»): зажата кнопка на квадрате, полосе оттенка или
 * прозрачности. Пока он идёт, цвет уходит редактору живьём (не чаще раза за кадр), а история редактора склеивает
 * все эти правки в один шаг отмены: иначе одно движение мышью стоило бы десятков нажатий «Отменить».
 *
 * Номер жеста растёт и начинается от часов: запомненное состояние редактора из прошлого запуска не совпадёт с новым.
 *
 * Жест общий на окно, а ждут его конца колонки правок всех редакторов (`use-color-settled.js`), поэтому зависшему
 * жесту нельзя дать стоять: кроме конца от самой палитры (отпускание, потеря указателя, уход окна) его гасит страховка.
 */
let current = 0;
let serial = Date.now();
let timer = 0;
let watching = false;
const listeners = new Set();
const announce = () => {
  for (const listener of [...listeners]) listener();
};

/* Указатель стоит дольше этого — жест не живой (кнопку отпустили там, где палитра не слышит). */
const IDLE_MS = 4000;
/* Указатель отпущен, а палитра конца не прислала: обычно он приходит за два кадра. */
const RELEASE_MS = 600;

const stop = (own) => {
  if (own !== undefined && current !== own) return;
  window.clearTimeout(timer);
  timer = 0;
  unwatch();
  if (!current) return;
  current = 0;
  announce();
};

const arm = (ms) => {
  window.clearTimeout(timer);
  const own = current;
  timer = window.setTimeout(() => stop(own), ms);
};

const onMoving = () => {
  if (current) arm(IDLE_MS);
};
const onReleased = () => {
  if (current) arm(RELEASE_MS);
};
/* Новое нажатие до всех обработчиков страницы: прежний жест к этому часу мёртв, а новый начнётся уже после. */
const onPressed = () => stop();
const onHidden = () => {
  if (typeof document !== "undefined" && document.hidden) stop();
};

const EVENTS = [
  [() => window, "pointermove", onMoving, { passive: true }],
  [() => window, "pointerup", onReleased, { passive: true }],
  [() => window, "pointercancel", onReleased, { passive: true }],
  [() => window, "blur", onReleased, { passive: true }],
  [() => window, "pagehide", onPressed, { passive: true }],
  [() => window, "pointerdown", onPressed, { capture: true, passive: true }],
  [() => document, "visibilitychange", onHidden, { passive: true }],
];

function watch() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  for (const [target, name, handler, options] of EVENTS)
    target().addEventListener(name, handler, options);
}

function unwatch() {
  if (!watching) return;
  watching = false;
  for (const [target, name, handler, options] of EVENTS)
    target().removeEventListener(name, handler, options);
}

/** Начало и конец жеста — для тех, кто держит тяжёлое до конца жеста (`use-color-settled.js`). */
export function subscribeColorGesture(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Номер идущего жеста; 0 — жеста нет. Брать в момент правки, а не в обновляющей функции: она может сработать позже. */
export const colorGestureId = () => current;

/** Начать жест; возвращает его конец (повторный и чужой конец ничего не гасят). */
export function beginColorGesture() {
  serial += 1;
  const own = serial;
  current = own;
  if (typeof window !== "undefined") {
    watch();
    arm(IDLE_MS);
  }
  announce();
  return () => {
    if (current !== own) return;
    if (typeof window === "undefined") {
      current = 0;
      announce();
    } else stop(own);
  };
}
