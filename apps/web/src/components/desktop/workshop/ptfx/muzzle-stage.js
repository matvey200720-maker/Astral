/*
 * Что играет кадр «Вспышек выстрелов»: слои клона вспышки (вспышка и вылет) —
 * ровно то, что встанет в игру. Вспышка и вылет ужаты под ОДИН потолок живых
 * частиц тем же `settleMuzzleLoad`, что считает строка нагрузки и установка:
 * вылет — до числа и жизни, которые оставит установка, вспышка — до ужатого
 * числа частиц; «Вместо вспышки» вспышку не играет; пара, что не помещается и в
 * минимуме (`floor`), в игру не встанет — кадр играет то, что в игре останется:
 * штатную вспышку ствола без вылета и без правок (замечание ведущей 28.11.2026:
 * кадр был в полтора раза гуще того, что поставит установка).
 *
 * Чистая функция — без холстов и движка: сцена (`environment-scene.js`) зовёт её
 * и собирает клон, тесты проверяют слои без WebGL.
 */

import {
  MUZZLE_BURST_DEFAULT_RATE,
  burstNeedsTexture,
  burstTextureName,
  findMuzzleShape,
  muzzleBurstLayer,
  muzzleParticleTune,
  settleMuzzleLoad,
} from "@modovik/ptfx-studio";

/**
 * @param {object} spec — `{ burst, flash, rate, rule, rules, upload }` (`setMuzzleBurst` сцены):
 *   `rule` — правило вспышки того ствола, что играет кадр (форма или штатная вспышка ствола);
 *   `rules` — выгрузка правил попаданий (для числа эмиттеров вылета)
 * @param {{ stockRule: string, hasRule: (rule: string) => boolean }} env — штатная вспышка кадра и «есть ли правило в выгрузке окна»
 * @returns {{ layers: object[], texture: string|null, failure: string, plan: object }}
 */
export function muzzleStage(spec, { stockRule, hasRule }) {
  const burst = spec?.burst || null;
  const flash = spec?.flash || null;
  const rate = Number(spec?.rate) || MUZZLE_BURST_DEFAULT_RATE;
  const shapeRule = flash?.shape ? findMuzzleShape(flash.shape).rule : "";
  const plan = settleMuzzleLoad({
    rule: shapeRule || spec?.rule || stockRule,
    count: flash?.count ?? 1,
    burst,
    rate,
    rules: spec?.rules || spec?.impact?.rules || null,
  });
  /* Пара не встанет: в игре остаётся штатная вспышка ствола. */
  if (plan.floor)
    return {
      layers: [{ donorEffect: stockRule }],
      texture: null,
      failure: "",
      plan,
    };
  const layers = [];
  let failure = "";
  if (!burst || burst.mode !== "instead") {
    const known = shapeRule && hasRule(shapeRule);
    if (shapeRule && !known) failure = "shape";
    const tune = flash
      ? muzzleParticleTune({ ...flash, count: plan.flashCount })
      : plan.flashClamped
        ? { spawnScale: plan.flashCount }
        : null;
    layers.push({
      donorEffect: known ? shapeRule : stockRule,
      ...(tune ? { tune } : {}),
    });
  }
  let texture = null;
  if (burst) {
    texture = burstNeedsTexture(burst)
      ? burstTextureName(burst, spec?.upload?.key || "preview")
      : null;
    layers.push(
      muzzleBurstLayer(burst, {
        texture,
        rules: spec?.rules || spec?.impact?.rules || null,
        count: plan.burst.count,
        life: plan.burst.life,
      }),
    );
  }
  return { layers, texture, failure, plan };
}
