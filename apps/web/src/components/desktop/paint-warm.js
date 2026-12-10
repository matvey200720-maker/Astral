import { useEffect, useRef } from "react";
import { ATTENTION_PASSIVE, getAttention } from "../../attention.js";
import {
  PREWARM_BOOT_MS,
  prewarmAllowed,
  trackInput,
} from "../ui/idle-gate.js";

/*
 * Растр впрок: градиенты, тени и фильтры рисуются один раз в простое (09.12.2026, perf-nav, круг 2).
 *
 * Первое открытие «Профиля», редактора и мастерской в запуске стоило худшего кадра 60–90 мс при свободном главном потоке: страница не виновата, кадр ждал видеокарту.
 * Skia собирает программу GPU под каждое сочетание «фигура + градиент/тень/фильтр» при первой отрисовке, ANGLE переводит её в шейдер D3D11 (в трассе: 30–110 задач
 * `ANGLEPlatformImpl::RunWorkerTask` на открытие, одна задача растра до 93 мс). Кэш шейдеров на диске этого не снимает: в замере тёплая папка данных кадр не изменила.
 * Окно настроек греет само себя целиком (`settings/SettingsPrewarm.jsx`, метка `data-paint-warm`), а остальным страницам собираться скрытыми нечем (профиль и редакторы
 * монтируются при открытии), поэтому здесь — словарь эффектов, что есть в стилях приложения: по ~160 крохотных элементов каждого вида, нарисованных почти прозрачными.
 *
 * ЧТО РИСУЕТСЯ. Градиенты (linear/radial/conic, 2–8 остановок, с резкими краями и повторяющиеся), тени (внешние, внутренние, в несколько слоёв, с размытием и без), фильтры
 * (`drop-shadow`, `blur`, яркость и прочие), на прямоугольнике, скруглённом прямоугольнике и круге; плюс обрезка по скруглению, маска, `clip-path`, режим смешивания, слой
 * с прозрачностью. Словарь — по структуре, не по цвету: программа от цвета не зависит (он уходит в uniform), от числа остановок и вида фигуры — зависит.
 *
 * КАК РИСУЕТСЯ. Элементы по 6 штук за такт простоя (`requestIdleCallback`), после каждой порции — два кадра, чтобы растр успел. Контейнер — `opacity: .004` (разница в
 * один уровень из 255, глазом не видна), `pointer-events: none`, `inert`, вне доступности; по окончании удаляется. Цвета не из токенов намеренно: это не интерфейс, а
 * образцы для видеокарты.
 *
 * КОГДА. Условия те же, что у остальных прогревов (`ui/idle-gate.js`): не раньше 10 с после старта окна, 2 с без ввода, окно видно, нет редактора и открытого окна, нет установки.
 * Сверх них — окно в фокусе: видно, но не в фокусе («passive», человек в другом окне и может играть) — не рисует, ждёт возвращения. Свёрнутое окно и без того скрыто
 * (замер в настоящем Electron: свёрнуто на 20 с — образцов 0, видеокарта 4,8 % одного ядра против 24,8 % при открытом окне; развернули — словарь отработал за ~1,5 с).
 * Ввод посреди порции — порция дорисовывается, следующая ждёт тишины (запоминается, на чём остановились). Один раз за запуск. Замер в настоящем Electron после простоя 16 с:
 * «Настройки → Профиль» потеряно 16 кадров, худший 76 мс → 6 кадров, 28 мс; «Мастерская → редактор» 17 / 63 мс → 11 / 35 мс; остальные переходы без перемен.
 */

const BATCH = 6;
const FRAMES_PER_BATCH = 2;
const TAIL_MS = 500;
const POLL_MS = 1_000;
const SHAPES = Object.freeze(["0", "12px", "50%"]);

const GRADIENTS = Object.freeze([
  "linear-gradient(180deg, rgba(255,255,255,.12), rgba(255,255,255,0))",
  "linear-gradient(90deg, #101012, #1d1d21 55%, #0a0a0b)",
  "linear-gradient(180deg, rgba(0,0,0,.6), rgba(0,0,0,.2) 40%, rgba(0,0,0,.9) 70%, #000)",
  "linear-gradient(90deg, #111 0 40%, #222 40% 100%)",
  "linear-gradient(0deg, #000 0%, #111 12%, #222 30%, #333 55%, #444 80%, #555 95%, #666 100%)",
  "repeating-linear-gradient(135deg, rgba(255,255,255,.06) 0 6px, transparent 6px 12px)",
  "radial-gradient(circle at 30% 20%, rgba(255,255,255,.2), transparent 60%)",
  "radial-gradient(120% 90% at 20% 0%, #1a1a1d, #050506 70%)",
  "radial-gradient(circle, #fff 0 30%, rgba(255,255,255,.3) 30% 60%, transparent 60%)",
  "radial-gradient(ellipse at 50% 100%, rgba(255,255,255,.18), rgba(255,255,255,.05) 40%, transparent 70%)",
  "radial-gradient(circle at 50% 50%, #fff 0 20%, #aaa 20% 40%, #555 40% 60%, transparent 60%)",
  "conic-gradient(#fff 0 62%, rgba(255,255,255,.28) 0)",
  "conic-gradient(from 0deg, #fff 0 25%, #888 25% 50%, #444 50% 75%, #111 75% 100%)",
  "conic-gradient(from 90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
  "conic-gradient(from 0deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #fa0, #f00)",
  "repeating-conic-gradient(#222 0 10deg, #111 10deg 20deg)",
]);

const SHADOWS = Object.freeze([
  "0 0 0 2px #0b0b0c",
  "0 10px 30px rgba(0,0,0,.5)",
  "0 14px 40px rgba(0,0,0,.65)",
  "-28px 0 64px rgba(0,0,0,.7)",
  "0 0 8px rgba(255,255,255,.55)",
  "0 0 0 1px rgba(255,255,255,.1), 0 8px 24px rgba(0,0,0,.4)",
  "inset 0 0 0 1px rgba(255,255,255,.12)",
  "inset 0 1px 0 rgba(255,255,255,.1)",
  "inset 0 0 20px rgba(0,0,0,.5)",
  "inset 0 1px 0 rgba(255,255,255,.1), 0 6px 18px rgba(0,0,0,.45)",
  "inset 0 0 0 1px rgba(255,255,255,.1), 0 8px 20px rgba(0,0,0,.4)",
  "0 2px 4px rgba(0,0,0,.4), 0 12px 32px rgba(0,0,0,.45)",
  "0 0 0 1px rgba(255,255,255,.2), 0 0 0 4px rgba(255,255,255,.08)",
  "inset 0 -1px 0 rgba(255,255,255,.08), inset 0 1px 0 rgba(255,255,255,.12), 0 4px 14px rgba(0,0,0,.5)",
]);

const FILTERS = Object.freeze([
  "drop-shadow(0 4px 12px rgba(0,0,0,.5))",
  "drop-shadow(0 0 6px rgba(255,255,255,.4))",
  "blur(12px)",
  "brightness(1.2)",
  "saturate(1.4)",
  "contrast(1.1)",
  "grayscale(1)",
  "invert(1)",
]);

/** Стили образцов: по одной строке `cssText` на элемент. Порядок стабилен — порции идут одним и тем же ходом. */
export function paintWarmItems() {
  const items = [];
  for (const gradient of GRADIENTS)
    for (const radius of SHAPES)
      items.push(`background:${gradient};border-radius:${radius}`);
  for (const shadow of SHADOWS)
    for (const radius of SHAPES)
      items.push(
        `background:#1b1b1d;box-shadow:${shadow};border-radius:${radius}`,
      );
  for (const filter of FILTERS)
    items.push(`background:#2a2a2e;filter:${filter};border-radius:12px`);
  for (const gradient of GRADIENTS)
    items.push(
      `background:#111;background-image:${gradient};overflow:hidden;border-radius:12px;position:relative`,
    );
  for (const gradient of GRADIENTS.slice(0, 8)) {
    items.push(
      `background:${gradient};-webkit-mask-image:linear-gradient(180deg,#000 80%,transparent);mask-image:linear-gradient(180deg,#000 80%,transparent)`,
    );
    items.push(`background:${gradient};clip-path:inset(0 round 12px)`);
    items.push(`background:${gradient};mix-blend-mode:screen`);
    items.push(`background:${gradient};opacity:.5;border-radius:12px`);
  }
  for (const shadow of SHADOWS.slice(0, 8)) {
    items.push(
      `background:#1b1b1d;box-shadow:${shadow};border-radius:12px;opacity:.6`,
    );
    items.push(
      `background:#1b1b1d;box-shadow:${shadow};border-radius:12px;transform:scale(.97)`,
    );
  }
  items.push("color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.6);background:#222");
  return items;
}

const HOST_STYLE =
  "position:fixed;left:0;top:44px;width:min(1400px,100vw);display:flex;flex-wrap:wrap;gap:30px;padding:30px;pointer-events:none;opacity:.004;z-index:2147483000";

let finished = false;
let claimed = false;

/** Для тестов: считать, что в этом запуске словарь ещё не рисовали. */
export function resetPaintWarm() {
  finished = false;
  claimed = false;
}

/** Окно видно, но не в фокусе: растр впрок (словарь и рисование окна настроек) ждёт, пока человек вернётся. */
export function paintWarmBackground() {
  return getAttention() === ATTENTION_PASSIVE;
}

/**
 * Словарь ещё впереди или идёт: окно настроек рисует себя впрок после него, не посреди (замер: окно, нарисованное во время словаря, при первом открытии стоило те же
 * 90 мс — нарисованное после него, 7 мс; видеокарта держит недавние программы, и порядок решает). Пока словарь никто не заказал или он отработал — ждать нечего.
 */
export function paintWarmPending() {
  return claimed && !finished;
}

function whenIdle(task) {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(task, { timeout: 1000 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(task, 50);
  return () => clearTimeout(id);
}

function nextFrames(count, task) {
  let left = count;
  let id = 0;
  const tick = () => {
    left -= 1;
    if (left <= 0) task();
    else id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

function makeHost() {
  const host = document.createElement("div");
  host.setAttribute("data-paint-warm-host", "");
  host.setAttribute("aria-hidden", "true");
  host.inert = true;
  host.style.cssText = HOST_STYLE;
  document.body.append(host);
  return host;
}

/**
 * Рисует словарь эффектов в простое. `busy` — идёт установка или заставка (то же, что у `useSettingsPrewarm`). Один раз за запуск; ввод откладывает следующую порцию.
 */
export function usePaintWarm({ busy = false } = {}) {
  const busyRef = useRef(busy);
  busyRef.current = busy;
  useEffect(() => {
    if (finished) return undefined;
    trackInput();
    claimed = true;
    const items = paintWarmItems();
    let cancel = () => {};
    let cancelled = false;
    let host = null;
    let index = 0;
    const schedule = (delay) => {
      cancel();
      if (delay > 0) {
        const id = setTimeout(step, delay);
        cancel = () => clearTimeout(id);
      } else cancel = whenIdle(step);
    };
    const finish = () => {
      host?.remove();
      host = null;
      finished = true;
    };
    function step() {
      if (cancelled) return;
      if (
        busyRef.current ||
        performance.now() < PREWARM_BOOT_MS ||
        !prewarmAllowed() ||
        paintWarmBackground() ||
        navigator.scheduling?.isInputPending?.()
      ) {
        schedule(POLL_MS);
        return;
      }
      if (index >= items.length) {
        cancel = nextFrames(FRAMES_PER_BATCH, () => {
          const id = setTimeout(finish, TAIL_MS);
          cancel = () => clearTimeout(id);
        });
        return;
      }
      host ||= makeHost();
      for (const css of items.slice(index, index + BATCH)) {
        const node = document.createElement("div");
        node.style.cssText = `width:30px;height:30px;${css}`;
        host.append(node);
      }
      index += BATCH;
      cancel = nextFrames(FRAMES_PER_BATCH, () => schedule(0));
    }
    schedule(POLL_MS);
    return () => {
      cancelled = true;
      claimed = false;
      cancel();
      host?.remove();
      host = null;
    };
  }, []);
}
