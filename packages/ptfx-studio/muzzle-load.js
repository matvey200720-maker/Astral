/*
 * Нагрузка ствола: сколько частиц вспышки и вылета одновременно в воздухе
 * (27.11.2026, замечание ведущей: «Веер дробовика» на темпе Mini SMG с вылетом —
 * до 384 живых частиц при потолке вылета 240). Вспышка и вылет — два слоя одного
 * клона, поэтому считаются вместе и против одного потолка
 * `MUZZLE_BURST_ALIVE_CAP`; окно и установка пользуются одними функциями.
 *
 * Живых частиц у ствола с темпом `rate` выстрелов в секунду — `rate × S`, где
 * `S` — частице-секунды одного выстрела (сумма по времени числа живых частиц:
 * число частиц × жизнь × темп часов эмиттера, закон Литтла). У вылета это
 * `эмиттеры × число × жизнь` (`burstAlive`); у вспышки `S` взято у движка окна на
 * правилах ядра игрока (`scripts/probe-muzzle-flash-load.mjs`) и множится на
 * «Сколько частиц» вспышки как есть. У лёгких форм при числе 0,25 частицы
 * целые, и нагрузка выше линейной (до 1,8 раза); у тяжёлых — в пределах 15 %.
 *
 * Ужатие под потолок: сначала вылет (число, потом жизнь — `burstCountFor`), потом
 * число частиц вспышки — не ниже предела ползунка (`MUZZLE_RANGE.min`), чтобы
 * форма не рассыпалась. Не помещается и так — `floor`: пара «форма + ствол»
 * слишком тяжела, установка её пропускает и говорит словами, окно предупреждает
 * заранее.
 */

import {
  MUZZLE_BURST_ALIVE_CAP,
  MUZZLE_BURST_DEFAULT_RATE,
  MUZZLE_BURST_LIMITS,
  burstAlive,
  burstCountFor,
  burstEmitterCount,
} from "./muzzle-burst.js";
import { MUZZLE_RANGE } from "./muzzle.js";

/*
 * Частице-секунды за выстрел при числе частиц ×1 (движок окна, база 27.11.2026,
 * `scripts/probe-muzzle-flash-load.mjs`). Форм, которых нет в базе окна
 * (`muz_alternate_star`, `muz_laser`, `muz_stungun`, `muz_pistol_silencer`),
 * здесь нет: их нагрузку посчитать нечем — она в расчёт не входит, а окно и
 * установка об этом говорят.
 */
export const MUZZLE_FLASH_SECONDS = Object.freeze({
  muz_pistol: 0.9,
  muz_assault_rifle: 0.82,
  muz_smg: 1.55,
  muz_shotgun: 16.45,
  muz_minigun: 0.47,
  muz_railgun: 3.92,
});

/** Частице-секунды за выстрел у правила вспышки `rule`; `null` — посчитать нечем. */
export const flashSeconds = (rule) =>
  MUZZLE_FLASH_SECONDS[String(rule || "").toLowerCase()] ?? null;

/** Живых частиц вспышки `rule` с числом `count` у ствола с темпом `rate`; `null` — посчитать нечем. */
export const flashAlive = (
  rule,
  count = 1,
  rate = MUZZLE_BURST_DEFAULT_RATE,
) => {
  const seconds = flashSeconds(rule);
  return seconds === null
    ? null
    : Math.round(Math.max(0, rate) * seconds * Math.max(0, count));
};

const hasFlash = (burst) => !burst || burst.mode !== "instead";

/**
 * Нагрузка ствола как есть: `rule` — правило вспышки (форма или штатная ствола),
 * `count` — «Сколько частиц» вспышки, `burst` — вылет ствола (или `null`).
 * «Вылет вместо вспышки» вспышки в воздухе не оставляет.
 */
export function muzzleLoad({
  rule,
  count = 1,
  burst = null,
  rate = MUZZLE_BURST_DEFAULT_RATE,
  rules = null,
}) {
  const flashOn = hasFlash(burst);
  const flash = flashOn ? flashAlive(rule, count, rate) : 0;
  const burstNow = burst ? burstAlive(burst, rate, rules) : 0;
  return {
    rate,
    flash: flash ?? 0,
    burst: burstNow,
    alive: (flash ?? 0) + burstNow,
    cap: MUZZLE_BURST_ALIVE_CAP,
    /* Вспышка есть, а её нагрузку посчитать нечем. */
    unknown: flashOn && Boolean(rule) && flash === null,
  };
}

/**
 * Что сделает установка со стволом: вылет и вспышка, ужатые под один потолок.
 * Возвращает `{ flashCount, flashClamped, flash, burst, alive, floor, unknown, … }`;
 * `burst` — `burstCountFor` с остатком потолка (или `null`), `floor` — и ужатое
 * не помещается.
 */
export function settleMuzzleLoad({
  rule,
  count = 1,
  burst = null,
  rate = MUZZLE_BURST_DEFAULT_RATE,
  rules = null,
}) {
  const cap = MUZZLE_BURST_ALIVE_CAP;
  const seconds = hasFlash(burst) ? flashSeconds(rule) : null;
  const perCount = seconds === null ? 0 : Math.max(0, rate) * seconds;
  const flashAt = (value) => Math.round(perCount * value);
  const unknown = hasFlash(burst) && Boolean(rule) && seconds === null;

  let flashCount = count;
  /* Вылет первым: ему остаётся потолок за вычетом вспышки. */
  let burstOut = burst
    ? burstCountFor(burst, rate, rules, cap - flashAt(flashCount))
    : null;
  const over = () =>
    flashAt(flashCount) + (burstOut ? burstOut.alive : 0) > cap;
  /* Вылет сжат до минимума, а всё равно не помещается (или вылета нет): число частиц вспышки. */
  if (perCount > 0 && over() && (!burstOut || burstOut.floor)) {
    const burstMin = burst
      ? Math.round(
          Math.max(0, rate) *
            burstEmitterCount(burst, rules) *
            MUZZLE_BURST_LIMITS.life.min,
        )
      : 0;
    const allowed = Math.floor(((cap - burstMin) / perCount) * 100) / 100;
    flashCount = Math.min(count, Math.max(MUZZLE_RANGE.min, allowed));
    burstOut = burst
      ? burstCountFor(burst, rate, rules, cap - flashAt(flashCount))
      : null;
  }
  const flash = flashAt(flashCount);
  const alive = flash + (burstOut ? burstOut.alive : 0);
  return {
    rate,
    flashCount,
    flashClamped: flashCount < count,
    flash,
    burst: burstOut,
    alive,
    cap,
    floor: alive > cap,
    unknown,
  };
}
