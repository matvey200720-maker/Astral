import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import VoiceStrip, { STRIP_BARS } from "../../../ui/voice-strip/VoiceStrip.jsx";
import { wavePeaks } from "../../../ui/voice-strip/strip-peaks.js";
import { silenceSounds } from "../../../../hooks/useSoundPlayer.js";
import { tr } from "../../../../locales/ui.js";

/*
 * Плеер с настоящей волной.
 *
 * Первый звук в интерфейсе Astral: до этой студии в окне не было ни одного
 * AudioContext, а «осциллограммы» рисовались палочками со статическими
 * высотами. Здесь волна считается из настоящего буфера, а воспроизведение
 * идёт через Web Audio — тем же буфером, который поедет в обработку.
 */

let sharedContext = null;
function audioContext() {
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Context) return null;
  if (!sharedContext) sharedContext = new Context();
  return sharedContext;
}

/**
 * Завести контекст окна заранее. Его создание открывает устройство вывода и стоит главному потоку десятки–сотни
 * миллисекунд (замер 22.10: 278 мс при ×4): если оно приходится на щелчок «Огонь», окно замирает ровно там, где ждут
 * звук (ТЗ 24.10.2026, п. 3). Студия зовёт это, как только открылась, а щелчку остаётся только `resume`.
 */
export function warmAudio() {
  const context = audioContext();
  if (!context) return false;
  /* Без щелчка по окну браузер контекст не запустит — это не ошибка, запустит первый щелчок. */
  Promise.resolve(context.resume?.()).catch(() => {});
  return true;
}

/** Декод любого поддержанного файла в AudioBuffer — умеет сам браузер. */
export async function decodeAudioBytes(arrayBuffer) {
  const context = audioContext();
  if (!context) throw new Error(tr("Браузер не поддерживает Web Audio."));
  return context.decodeAudioData(arrayBuffer.slice(0));
}

/*
 * Готовые сэмплы — в буфер для воспроизведения.
 *
 * Через общий контекст окна, а не через новый: превью раньше заводило свой
 * `AudioContext` на каждый пересчёт, только чтобы создать буфер, — а Chromium
 * держит их считанное число и ругается на каждый лишний.
 */
export function audioBufferFromChannels(channels, sampleRate) {
  const context = audioContext();
  const list = (channels || []).filter(Boolean);
  if (!context || !list.length) return null;
  const buffer = context.createBuffer(list.length, list[0].length, sampleRate);
  list.forEach((samples, index) => buffer.copyToChannel(samples, index));
  return buffer;
}

/*
 * Одно воспроизведение на всё окно: строка списка, закреплённый плеер и
 * превью инспектора делят один источник, и новый ▶ всегда глушит прежний —
 * два выстрела внахлёст ничего не дают услышать.
 *
 * Источник хранится набором, а не одной ссылкой: глушение — это «тишина в
 * окне», и снять с воспроизведения надо всё, что звучит, а не последнее.
 */
const voices = new Set();

export function stopPlayback() {
  const playing = [...voices];
  voices.clear();
  for (const source of playing) {
    try {
      source.stop();
    } catch {
      /* источник уже отыграл */
    }
  }
}

/*
 * Проиграть буфер один раз; возвращает остановку именно этого запуска.
 *
 * `onEnded` узнаёт, доиграл ли звук сам или его оборвали: «Слушать подряд»
 * переходит к следующей дорожке только в первом случае. Иначе любой другой ▶
 * в окне — в инспекторе, на карточке — обрывал текущую дорожку обхода, обход
 * принимал это за её конец, включал следующую и глушил только что нажатое.
 */
export function playBuffer(buffer, { onEnded, maxSeconds = 0, offset = 0 } = {}) {
  const context = audioContext();
  if (!context || !buffer) return () => {};
  stopPlayback();
  void context.resume?.();
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.onended = () => {
    /* Оборванный звук `stopPlayback` уже вынул из набора. */
    const natural = voices.delete(source);
    onEnded?.({ interrupted: !natural });
  };
  /* `offset` — пауза полоски голоса: звук идёт дальше с того места, где встал. */
  const from = Math.min(Math.max(0, offset), buffer.duration);
  if (maxSeconds > 0 && buffer.duration - from > maxSeconds)
    source.start(0, from, maxSeconds);
  else if (from > 0) source.start(0, from);
  else source.start();
  voices.add(source);
  return () => {
    if (voices.has(source)) stopPlayback();
  };
}

/**
 * Часы живого звука: контекст окна, его «сейчас» и перевод его времени в
 * часы страницы (`performance.now()`) — по ним сцена ставит вспышку на тот
 * же кадр, где звучит выстрел. `null` — Web Audio в окне нет.
 */
export function liveClock() {
  const context = audioContext();
  if (!context) return null;
  void context.resume?.();
  const now = context.currentTime;
  const stamp = context.getOutputTimestamp?.();
  const anchored = stamp && stamp.contextTime > 0 && stamp.performanceTime > 0;
  return {
    now,
    toPage: (time) =>
      anchored
        ? stamp.performanceTime + (time - stamp.contextTime) * 1000
        : performance.now() + (time - now) * 1000,
  };
}

/**
 * Один звук на часах контекста — в общий набор голосов, не глуша
 * остальных. Им живёт стрельба без конца: расписание пополняется на ходу, и
 * новый выстрел не имеет права обрывать прежние. `stopPlayback()` глушит и
 * эти голоса — любой ▶ в окне по-прежнему один.
 */
export function scheduleVoice(buffer, when, { gain = 1 } = {}) {
  const context = audioContext();
  if (!context || !buffer) return null;
  const source = context.createBufferSource();
  source.buffer = buffer;
  let node = source;
  if (gain !== 1) {
    const level = context.createGain();
    level.gain.value = gain;
    source.connect(level);
    node = level;
  }
  node.connect(context.destination);
  source.onended = () => voices.delete(source);
  source.start(Math.max(context.currentTime, when));
  voices.add(source);
  return source;
}

/** Снять один запланированный звук, не трогая остальные. */
export function cancelVoice(source) {
  if (!source || !voices.delete(source)) return;
  try {
    source.stop();
  } catch {
    /* источник уже отыграл */
  }
}

/**
 * Несколько звуков по расписанию — очередь стрельбища, серия попаданий.
 *
 * Тот же контекст и тот же набор голосов, что у `playBuffer`: любой ▶ в окне
 * глушит очередь, и очередь глушит всё, что звучало. Время — секунды от
 * начала очереди; ответ — когда очередь начнётся на часах страницы
 * (`performance.now()`), чтобы сцена показала вспышку в ту же миллисекунду,
 * что звучит выстрел.
 *
 * @param {Array<{buffer: AudioBuffer, at: number, gain?: number}>} entries
 * @returns {{startsAt: number, endsAt: number} | null}
 */
export function playSchedule(entries, { onEnded } = {}) {
  const context = audioContext();
  const list = (entries || []).filter((entry) => entry?.buffer);
  if (!context || !list.length) return null;
  stopPlayback();
  void context.resume?.();
  const lead = 0.06;
  const base = context.currentTime + lead;
  let last = 0;
  let finalSource = null;
  for (const entry of list) {
    const source = context.createBufferSource();
    source.buffer = entry.buffer;
    let node = source;
    if (entry.gain !== undefined && entry.gain !== 1) {
      const gain = context.createGain();
      gain.gain.value = entry.gain;
      source.connect(gain);
      node = gain;
    }
    node.connect(context.destination);
    source.start(base + entry.at);
    voices.add(source);
    const ends = entry.at + entry.buffer.duration;
    if (ends >= last) {
      last = ends;
      finalSource = source;
    }
    source.onended = () => {
      const natural = voices.delete(source);
      if (source === finalSource) onEnded?.({ interrupted: !natural });
    };
  }
  const startsAt = performance.now() + lead * 1000;
  return { startsAt, endsAt: startsAt + last * 1000 };
}

/*
 * Цвет волны приходит объявлением CSS — `var(--astral-accent)` по умолчанию,
 * `var(--astral-positive, …)` у превью «как уедет в игру». Холст переменных не
 * понимает: невалидное значение `fillStyle` он молча пропускает и рисует
 * чёрным по чёрному. Именно это здесь и происходило с первого дня — волна была
 * не акцентной, а чёрной, и на тёмной теме её не было видно вовсе.
 *
 * Поэтому переменная разворачивается в живое значение у самого холста: так
 * работает и запасной цвет внутри `var(…, …)`, и тема — у холста она та же,
 * что у всего вокруг.
 */
export function resolveColor(value, node) {
  const text = String(value || "").trim();
  const token = /var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)/.exec(text);
  if (!token || !node) return text || "#ffffff";
  const live = getComputedStyle(node).getPropertyValue(token[1]).trim();
  return live || String(token[2] || "").trim() || "#ffffff";
}

/*
 * Дорожка буфера для полоски: играет, пауза (запоминает место), дальше с того же места. Любой другой ▶ окна (`stopPlayback`) снимает
 * её в покой; своя пауза и свой перезапуск — нет: у каждого запуска свой номер, конец чужого запуска не считается.
 */
function useBufferTrack(buffer) {
  const [track, setTrack] = useState({ buffer, state: "idle" });
  const run = useRef({ stop: null, startedAt: 0, offset: 0, turn: 0 });
  const state = track.buffer === buffer ? track.state : "idle";

  const position = useCallback(() => {
    const current = run.current;
    const now = audioContext()?.currentTime ?? current.startedAt;
    return Math.min(buffer?.duration || 0, current.offset + Math.max(0, now - current.startedAt));
  }, [buffer]);

  /* Смена буфера или уход полоски — звук снят, место забыто. */
  useEffect(
    () => () => {
      const current = run.current;
      current.turn += 1;
      current.stop?.();
      Object.assign(current, { stop: null, offset: 0 });
    },
    [buffer],
  );

  const start = (offset) => {
    const current = run.current;
    silenceSounds();
    current.turn += 1;
    const turn = current.turn;
    current.offset = offset;
    current.startedAt = audioContext()?.currentTime ?? 0;
    current.stop = playBuffer(buffer, {
      offset,
      onEnded: () => {
        if (current.turn !== turn) return;
        Object.assign(current, { stop: null, offset: 0 });
        setTrack({ buffer, state: "idle" });
      },
    });
    setTrack({ buffer, state: "playing" });
  };

  const pause = () => {
    const current = run.current;
    const at = position();
    current.turn += 1;
    current.stop?.();
    Object.assign(current, { stop: null, offset: at });
    setTrack({ buffer, state: "paused" });
  };

  const toggle = () => {
    if (!buffer) return;
    if (state === "playing") pause();
    else start(state === "paused" ? run.current.offset : 0);
  };

  const clockOf = useCallback(
    () => (buffer ? { duration: buffer.duration, currentTime: state === "playing" ? position() : run.current.offset } : null),
    [buffer, state, position],
  );
  return { state, toggle, clockOf };
}

/*
 * Звук мастерской — та же полоска голоса, что у звуков каталога (`ui/voice-strip/`, владелец 05.12.2026: «все звуки в одном стиле»):
 * 64 столбика по громкости буфера, нажатие — играть, второе — пауза, третье — дальше с того же места. Играет Web Audio тем же
 * буфером, что поедет в обработку; звук проигрывателя окна (каталог, страница мода) при этом снимается — звук в окне один.
 */
export default function WaveformPlayer({ buffer, label = "", disabled = false }) {
  const peaks = useMemo(() => (buffer ? wavePeaks(buffer, STRIP_BARS) : null), [buffer]);
  const { state, toggle, clockOf } = useBufferTrack(buffer);
  return (
    <div className="snd-player">
      <VoiceStrip peaks={peaks} state={state} clockOf={clockOf} onToggle={toggle} label={label} disabled={disabled || !buffer} className="snd-player-strip" />
      {label && <small>{label}</small>}
    </div>
  );
}
