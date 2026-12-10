/*
 * Где в игре стоят интерьеры, чьё место пак не называет. Пак подменяет штатный интерьер (казино Diamond — «Главный зал»
 * `vw_dlc_casino_main`), и его экземпляр — в картах расстановки самой игры (`…int_placement….rpf`, `interiors….rpf`). Место нужно общей
 * сцене залов (`whole.js`) и порталам (`portalsToStreet`): без него проход в такой зал выглядел улицей. Читаются все такие карты разом
 * (около 160, несколько секунд), найденное и не найденное — в кэше Astral по отпечатку игры.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { openRpfFile } from "@modovik/rpf7/node";
import { archivesOf } from "./game-names.js";
import { readMapData } from "./meta.js";

const PLACEMENT = /(int_placement|interiors)[^/]*\.rpf\/[^/]+\.ymap$/i;

/**
 * `hashes` — архетипы MLO без места в паке. Ответ — `Map<хеш, { position, rotation }>` найденных; порядок архивов тот же, что у игры
 * (`archivesOf`), позднейший (дополнение) главнее.
 */
export async function gameInteriorPlaces({ gameRoot, keys = null, hashes, stamp = "", cacheFile = null, archives = archivesOf, open = openRpfFile, readMap = readMapData }) {
  const wanted = [...new Set((hashes || []).map((hash) => hash >>> 0))];
  if (!wanted.length) return new Map();
  const cached = cacheFile ? await fs.readFile(cacheFile, "utf8").then((text) => JSON.parse(text)).catch(() => null) : null;
  const known = cached?.stamp === stamp && cached.places ? cached.places : {};
  const missing = new Set(wanted.filter((hash) => !(hash in known)));
  if (missing.size) {
    const found = {};
    for (const archive of await archives(gameRoot)) {
      const rpf = await open(archive.file, { keys }).catch(() => null);
      if (!rpf) continue;
      for (const { path: entry } of rpf.entries) {
        if (!PLACEMENT.test(entry)) continue;
        let map = null;
        try {
          map = readMap(await rpf.read(entry));
        } catch {
          continue;
        }
        for (const entity of map?.entities || [])
          if (missing.has(entity.archetype >>> 0)) found[entity.archetype >>> 0] = { position: entity.position, rotation: entity.rotation };
      }
      await rpf.close?.();
    }
    for (const hash of missing) known[hash] = found[hash] || null;
    if (cacheFile) {
      await fs.mkdir(path.dirname(cacheFile), { recursive: true });
      await fs.writeFile(cacheFile, JSON.stringify({ stamp, places: known })).catch(() => {});
    }
  }
  return new Map(wanted.filter((hash) => known[hash]).map((hash) => [hash, known[hash]]));
}
