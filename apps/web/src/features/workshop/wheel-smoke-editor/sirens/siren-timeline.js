/*
 * Что в этот миг делает каждый огонь маячка — по данным записи игры.
 *
 * ТЕМП. `sequencer` — 32 бита, старший играет первым; один бит — одна доля
 * темпа `sequencerBpm × timeMultiplier` (как описывают это руководства по
 * carcols; в самой игре Astral это не измерял). `flash` мигает рисунком
 * `flashiness`, прожектор (`rotate`) горит рисунком `rotation`.
 *
 * НАПРАВЛЕНИЕ — из данных: кости `siren1…20` не повёрнуты, а угол огня в
 * радианах считается от носа машины против часовой стрелки (у задних огней
 * `flashiness.delta` = π, у боковых — π/2 и 3π/2). У прожектора `rotation.start`
 * задаёт его начальную фазу. СКОРОСТЬ ВРАЩЕНИЯ прожектора в данных читается
 * неоднозначно, поэтому в кадре она приближённая: оборот за две доли.
 */

export const SIREN_BITS = 32;
/** Долей на один оборот прожектора в кадре — приближение (см. шапку). */
export const ROTATOR_BEATS = 2;
/* Лампа разгорается быстрее, чем гаснет: миг на включение и на послесвечение, секунды. */
const RISE = 0.025;
const FALL = 0.07;

/** Длина одной доли, секунды. */
export const beatSeconds = (entry) =>
  60 / Math.max(1, (entry?.bpm || 0) * (entry?.timeMultiplier || 1));

/** Бит `index` рисунка: 0-й — старший. */
export const sequenceBit = (sequencer, index) =>
  (sequencer >>>
    (SIREN_BITS - 1 - (((index % SIREN_BITS) + SIREN_BITS) % SIREN_BITS))) &
  1;

/** Яркость 0…1 по рисунку в миг `time` (секунды) при доле `beat`. */
export function sirenLevel(sequencer, time, beat) {
  const at = Math.max(0, time) / beat;
  const index = Math.floor(at);
  const since = (at - index) * beat;
  const now = sequenceBit(sequencer, index);
  const before = sequenceBit(sequencer, index - 1);
  if (now) return before ? 1 : Math.min(1, since / RISE);
  return before ? Math.max(0, 1 - since / FALL) : 0;
}

/** Направление луча по углу огня: 0 — вперёд (+Y кадра), π/2 — влево. */
export const beamDirection = (angle) => [-Math.sin(angle), Math.cos(angle), 0];

/**
 * Огонь в миг `time`: `{ level, angle, spin }` — яркость 0…1, угол луча
 * (радианы) и на сколько повернулся прожектор от начала (для его отражателя).
 */
export function sirenLightState(entry, light, time) {
  const beat = beatSeconds(entry);
  if (light.rotate) {
    const turn =
      (light.rotation.direction ? -1 : 1) *
      ((Math.PI * 2 * Math.max(0, time)) / (beat * ROTATOR_BEATS));
    const sequencer = light.rotation.sequencer;
    return {
      level: sequencer ? sirenLevel(sequencer, time, beat) : 1,
      angle: light.rotation.delta + light.rotation.start + turn,
      spin: turn,
    };
  }
  const level = light.flash
    ? sirenLevel(light.flashiness.sequencer, time, beat)
    : 1;
  return { level, angle: light.flashiness.delta, spin: 0 };
}

/**
 * Насколько ореол огня виден камерой: луч смотрит на неё — полный, от неё —
 * слабый. У прожектора луч узкий, и ореол вспыхивает, когда он проходит по
 * камере. `toCamera` — направление от огня к камере (метры кадра).
 */
export function coronaFacing(light, angle, toCamera) {
  const [x, y] = beamDirection(angle);
  const length = Math.hypot(toCamera[0], toCamera[1]) || 1;
  const dot = (x * toCamera[0] + y * toCamera[1]) / length;
  if (light.rotate) return 0.12 + 0.88 * Math.max(0, dot) ** 6;
  const ramp = Math.min(1, Math.max(0, (dot + 0.45) / 1.1));
  return 0.3 + 0.7 * ramp * ramp * (3 - 2 * ramp);
}
