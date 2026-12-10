/*
 * Лампы сцены интерьера (01.12.2026, «Свет» простого режима): записи `LightAttributes` своих моделей пака (`.ydr`) в осях кадра — тем же преобразованием, что и вершины
 * вещи. Кадр светит ими приблизительно (`lamp-slots.js`: ближние к глазу и яркие), а цвет лампы берёт из работы без пересборки сцены.
 *
 * Запись лампы — как у зала арены (`scripts/lib/arena-stock.mjs: hallLamps`), плюс `n`, номер вещи сцены: `t` тип (p/s/c), `p` место, `d` куда светит, `c` цвет `[r, g, b]` (0…255, как слоты ламп кадра: строка вместо массива даёт NaN и чёрный кадр),
 * `i` сила игры, `f` дальность, `e` показатель затухания, `o` внешний угол конуса. Берутся только свои модели пака (`p:`): штатные модели игры установка не правит.
 * В сцене не больше `PER_ROOM` самых ярких ламп комнаты и `TOTAL` всего: список едет в заголовке сцены. Рядом — счёт того, что правит установка (`stats`): сколько моделей `.ydr`
 * и сколько ламп в них (без сигнальных огоньков, как у `light-patch.js`) и сколько составных моделей (`.yft`, `.ydd`) со светом: их свет установка не меняет.
 */

import { placementRotation, placementTransform } from "@modovik/climb-contract/recolor/placement";
import { isIndicatorLight } from "@modovik/street-light-contract/lamps";
import { readModelLights } from "../model-lights.js";

export const LAMPS_PER_ROOM = 80;
export const LAMPS_TOTAL = 900;
const OWN = "p:";
const round = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits;
const bytesOf = (colour) => [0, 1, 2].map((at) => Math.max(0, Math.min(255, (colour?.[at] ?? 255) | 0)));

const isSignal = (light) => isIndicatorLight({ colour: { r: light.colour[0], g: light.colour[1], b: light.colour[2] }, intensity: light.intensity, falloff: light.falloff });

/**
 * `entities` — сущности сцены (`[номер, слот файла, x, y, z, qx, qy, qz, qw, масштаб XY, масштаб Z, тинт, флаги, комната, портал]`), `files` — файлы по слотам,
 * `read(адрес)` — чтение файла, `drawn` — номера вещей, что есть в кадре, `others` — адреса остальных файлов интерьера (`p:…`, список установки): расставлены они в кадре или нет, установка правит каждый, поэтому счёт берёт и их (ламп кадру они
 * не дают); `lightsOf(байты)` — читатель света (подменяется тестом). Ответ — `{ lamps, stats: { models, lights, composite } }`.
 */
export async function sceneLamps({ entities, files, read, drawn, others = [], lightsOf = (bytes) => readModelLights(bytes).lights }) {
  const byAddress = new Map();
  const stats = { models: 0, lights: 0, composite: 0 };
  const lightsAt = async (address) => {
    if (byAddress.has(address)) return byAddress.get(address);
    let found = [];
    if (address.startsWith(OWN) && /\.(ydr|yft|ydd)$/i.test(address)) {
      try {
        const bytes = await read(address);
        const all = bytes ? lightsOf(bytes) : [];
        if (/\.ydr$/i.test(address)) {
          const changeable = all.filter((light) => !isSignal(light)).length;
          if (changeable) {
            stats.models += 1;
            stats.lights += changeable;
          }
          found = all.filter((light) => light.intensity > 0 && light.falloff > 0);
        } else if (all.length) stats.composite += 1;
      } catch {
        found = [];
      }
    }
    byAddress.set(address, found);
    return found;
  };
  const lightsOfSlot = (slot) => lightsAt(String(files[slot] || ""));
  const rooms = new Map();
  for (const row of entities) {
    const [index, slot, px, py, pz, qx, qy, qz, qw, sxy, sz] = row;
    /* Счёт идёт по всем вещам: установка правит каждую модель пака, стоит она в кадре или нет. */
    const lights = await lightsOfSlot(slot);
    if (!lights.length || (drawn && !drawn.has(index))) continue;
    const entity = { position: [px, py, pz], rotation: [qx, qy, qz, qw], scaleXY: sxy, scaleZ: sz };
    const place = placementTransform(entity);
    const turn = placementRotation(entity);
    const list = rooms.get(row[13]) || rooms.set(row[13], []).get(row[13]);
    for (const light of lights) {
      const direction = turn(light.direction);
      const length = Math.hypot(...direction) || 1;
      list.push({
        t: String(light.type || "point")[0],
        p: place(light.position).map((value) => round(value, 2)),
        d: direction.map((value) => round(value / length, 3)),
        c: bytesOf(light.colour),
        i: round(light.intensity, 2),
        f: round(light.falloff, 1),
        e: round(light.exponent || 0, 1),
        o: round(light.cone?.[1] || 0, 1),
        n: index,
      });
    }
  }
  for (const address of others) await lightsAt(String(address));
  const bright = (lamp) => lamp.i * lamp.f;
  /* Кадр раздаёт слоты отдельно прожекторам и точечным (`lamp-slots.js`): у комнаты берутся лучшие тех и других, а не только самые яркие вперемешку. */
  const best = (list, count) => list.sort((a, b) => bright(b) - bright(a)).slice(0, count);
  const picked = [...rooms.values()].flatMap((list) => [
    ...best(list.filter((lamp) => lamp.t === "s"), Math.ceil(LAMPS_PER_ROOM * 0.6)),
    ...best(list.filter((lamp) => lamp.t !== "s"), Math.floor(LAMPS_PER_ROOM * 0.4)),
  ]);
  return { lamps: best(picked, LAMPS_TOTAL), stats };
}
