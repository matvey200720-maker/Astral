import { celestialDirections } from "@modovik/timecycle";

/*
 * Взгляд на луну (27.11.2026, приёмка «Своей картинки»): человек выбрал картинку вместо луны, а кадр неба смотрел мимо — луна стояла у верхнего
 * края под лентой времени, и выбранного не было видно. Здесь считается, куда повернуть камеру, чтобы луна оказалась посреди кадра в открытом небе.
 *
 * Оси те же, что у шейдера неба и камеры кадров (`sky-renderer.js`, `stage-camera.js`): Z вверх, рыскание — от севера (оси Y) к востоку (оси X),
 * взгляд вперёд — (sin рыск · cos тангаж, cos рыск · cos тангаж, sin тангаж). Луна ходит по `celestialDirections` — тем же расчётом, по которому
 * её рисует шейдер.
 */

/** Час, на который встаёт лента, когда луны в выбранный час в небе нет: полночь (как у «Луны и звёзд», `LIGHT_HOURS.moon`). */
export const MOON_HOUR = 0;
/** Луна «в открытом небе»: синус её высоты над горизонтом не меньше этого (≈ 7°) — ниже она у домов и в дымке. */
export const MOON_OPEN_SKY = 0.12;

/** Стоит ли луна на этот час выше горизонта настолько, чтобы её было видно в открытом небе. */
export function moonInOpenSky(hour) {
  return celestialDirections(hour).moon.z >= MOON_OPEN_SKY;
}

/**
 * Куда смотреть, чтобы луна была посреди кадра: `{ yaw, pitch, hour }`. Луны в этот час в небе нет — смотрим на неё в полночь, и `hour` говорит,
 * какой час при этом ставить на ленту (`hour` совпадает с входным, когда луна уже в небе).
 */
export function moonAim(hour) {
  const shown = moonInOpenSky(hour) ? hour : MOON_HOUR;
  const { moon } = celestialDirections(shown);
  return {
    yaw: Math.atan2(moon.x, moon.y),
    pitch: Math.asin(Math.min(Math.max(moon.z, -1), 1)),
    hour: shown,
  };
}
