import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { burstClock, startBurst, stopBurst } from "./sound-burst-engine.js";

// Проигрыватель один на окно, одновременно звучит одна дорожка (eb2ad1266, 28.09.2026).
// Общий scope связывает кадр на странице мода со списком под ним (Т-114, 30.09.2026);
// без scope у компонента своя область: файлы разных заявок называются одинаково.
// Состояние дорожки: владелец и ключ; tick растёт при каждой смене. По нему React узнаёт,
// что пора перерисоваться, а прерванный play — что его опередили.
// Пауза (полоска голоса, владелец 05.12.2026): повторное нажатие на играющий звук ставит его на паузу, а не снимает — дорожка
// остаётся за владельцем, место на полоске видно, третье нажатие играет дальше с того же места. Любой другой звук снимает и паузу.
let el = null;
let tick = 0;
let who = null;
let what = null;
let paused = false;
const subs = new Set();

const watch = (fn) => (subs.add(fn), () => subs.delete(fn));

const announce = () => {
  tick += 1;
  subs.forEach((fn) => fn());
};

const reset = (owner, key) => {
  who = owner;
  what = key;
  paused = false;
  announce();
};

const makeAudio = () => {
  const audio = Object.assign(new Audio(), { volume: 0.6 });
  audio.addEventListener("ended", () => who && reset(null, null));
  return audio;
};

const halt = (owner) => {
  if (who !== owner) return;
  el.pause();
  stopBurst();
  reset(null, null);
};

// Тот же звук ещё раз: играл — пауза, стоял на паузе — дальше с того же места. Очередь выстрелов на паузу не встаёт: её расписание
// уже на часах контекста, поэтому второе нажатие её снимает, как раньше.
const flip = async (owner) => {
  if (burstClock()) return halt(owner);
  paused = !paused;
  announce();
  const mine = tick;
  if (paused) return el.pause();
  try {
    await el.play();
  } catch (error) {
    if (tick === mine) {
      reset(null, null);
      throw error;
    }
  }
  return undefined;
};

// Очередь выстрелов (16.11.2026, список «Звуки мода» в каталоге): `options.burst` — `{ interval, shots }` из `burstPlan`. Очередь — того же
// звука по расписанию на Web Audio (`sound-burst-engine.js`), её состояние — то же «играет» этого проигрывателя: любой другой звук, стоп и
// уход с экрана снимают её так же, как <audio>. Очередь недоступна (нет Web Audio, файла, разбора) — звук играет одним выстрелом, как раньше.
const begin = async (owner, key, source, options) => {
  if (who === owner && what === key) return flip(owner);
  el ??= makeAudio();
  el.pause();
  stopBurst();
  reset(owner, key);
  const mine = tick;
  try {
    let src = source;
    if (typeof src === "function") src = await src();
    // Нажали другой звук или стоп, пока добывали адрес: прерванное сбоем не считается.
    if (tick === mine && options?.burst) {
      const outcome = await startBurst({
        url: src,
        burst: options.burst,
        isCurrent: () => tick === mine,
        onEnded: () => reset(null, null),
      });
      if (outcome !== "unavailable") return;
    }
    if (tick === mine) {
      Object.assign(el, { src, currentTime: 0 });
      await el.play();
    }
  } catch (error) {
    if (tick === mine) {
      reset(null, null);
      throw error;
    }
  }
};

/** Снять любой звук проигрывателя окна: полоска мастерской играет буфер сама (`WaveformPlayer.jsx`), а звук в окне один. */
export const silenceSounds = () => {
  if (who) halt(who);
};

export const useSoundPlayer = (scope) => {
  const [own] = useState(Object);
  const owner = scope || own;
  useSyncExternalStore(watch, () => tick);
  // Прогресс читают прямо в кадре анимации, поэтому элемент отдаётся функцией. Идёт очередь выстрелов — отдаются её часы
  // (`duration`, `currentTime`, как у элемента), иначе сам <audio>.
  const audio = useCallback(() => (who === owner && (burstClock() || el)) || null, [owner]);
  const stop = useCallback(() => halt(owner), [owner]);
  const play = useCallback((...args) => begin(owner, ...args), [owner]);
  useEffect(() => () => halt(owner), [owner]);
  const mine = who === owner;
  return { playing: mine && !paused ? what : null, paused: mine && paused ? what : null, play, stop, audio };
};

/*
 * Одна дорожка для полоски голоса (`components/ui/voice-strip/`): только её состояние — «idle», «playing» или «paused». Снимок —
 * строка, поэтому полоска перерисовывается, лишь когда меняется её собственная дорожка, а не любой звук окна: на десятках карточек
 * сетки нажатие одной не трогает остальные. `scope` общий у кадра и списка одного мода (нажатый в кадре горит в списке);
 * без него у полоски своя область.
 */
// Сколько полосок каждой дорожки стоит на экране: «владелец → ключ → число».
const shown = new Map();

const countOf = (owner, key) => shown.get(owner)?.get(key) || 0;

const mark = (owner, key, step) => {
  const keys = shown.get(owner) || new Map();
  const next = (keys.get(key) || 0) + step;
  if (next > 0) keys.set(key, next);
  else keys.delete(key);
  if (keys.size) shown.set(owner, keys);
  else shown.delete(owner);
};

/*
 * Ушла полоска звучащей дорожки — звук снимается, но только когда на экране не осталось другой полоски той же дорожки. Проверка —
 * после того, как React поставил новые полоски того же кадра: окно «Просмотр» при смене строки ставит полоску заново, и звук общего
 * банка соседа не должен обрываться.
 */
const leave = (owner, key) => {
  mark(owner, key, -1);
  queueMicrotask(() => {
    if (who === owner && what === key && countOf(owner, key) === 0) halt(owner);
  });
};

export const useSoundTrack = (scope, key) => {
  const [own] = useState(Object);
  const owner = scope || own;
  const state = useSyncExternalStore(watch, () => (who === owner && what === key ? (paused ? "paused" : "playing") : "idle"));
  const audio = useCallback(() => (who === owner && what === key && (burstClock() || el)) || null, [owner, key]);
  const toggle = useCallback((source, options) => begin(owner, key, source, options), [owner, key]);
  useEffect(() => {
    mark(owner, key, 1);
    return () => leave(owner, key);
  }, [owner, key]);
  return { state, toggle, audio };
};
