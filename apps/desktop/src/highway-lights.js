/*
 * «Фонари вдоль трасс» (ТЗ 12.12.2026): столбы вдоль загородных дорог GTA V — карты районов с новыми сущностями.
 *
 * Места столбов считает не установщик, а подготовка (`scripts/prepare-highway-lights.mjs`: узлы дорог игры, земля по
 * столкновениям, штатные фонари), и они лежат в плане `resources/highway-lights/plan.json`. Установщик только:
 *
 *   1. открывает план и сверяет его с описью окна (битый план в игру не едет);
 *   2. выбирает места по настройкам работы (`highwayChoose`: выключатели, плотность, стороны);
 *   3. кладёт на каждое место сущность — штатная модель столба, поворот консоли к дороге, дальность видимости
 *      (`highwayEntity`) — в карту района, которая стоит у игрока (`appendMapEntities`: карта в её же месте, а не новая —
 *      новую карту в пакете игра не знает);
 *   4. отдаёт готовые карты пакету фонарей: они уезжают в тот же контейнер `x64/astral/astral_lights.rpf`, что и правленые
 *      модели, поэтому одноимённые карты других работ в плане не участвуют (хозяек выбирает подготовка), а свет, краска и
 *      украшения столбов — те же, что правит редактор у остальных фонарей.
 *
 * Снятие — как у остальных фонарей: контейнер уходит целиком, игра возвращается к своим картам байт в байт.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  HIGHWAY_CLASSES,
  HIGHWAY_PLAN,
  highwayChanged,
  highwayChoose,
  highwayEntity,
  highwayLodLight,
  highwayModelAt,
  normalizeHighwaySection,
} from "@modovik/street-light-contract/lamps";
import { appendMapEntities } from "./map-entities-append.js";
import { appResourcesPath } from "./runtime-paths.js";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const exists = (target) =>
  fs
    .access(target)
    .then(() => true)
    .catch(() => false);

/** Где лежит план: рядом с приложением (собранный) или в репозитории (разработка); переменная — для тестов. */
export async function highwayResourceRoot() {
  const candidates = [
    process.env.ASTRAL_HIGHWAY_RESOURCES,
    appResourcesPath() && path.join(appResourcesPath(), "highway-lights"),
    path.resolve(dirname, "../../../resources/highway-lights"),
  ].filter(Boolean);
  for (const candidate of candidates) if (await exists(path.join(candidate, "plan.json"))) return candidate;
  throw new Error("План фонарей вдоль трасс не найден рядом с приложением — переустановите Astral.");
}

/** План мест: `{ hosts: [[имя, адрес]], rows: [...] }`; отпечаток — как у описи окна. */
export async function openHighwayPlan(root = null) {
  const text = await fs.readFile(path.join(root || (await highwayResourceRoot()), "plan.json"), "utf8").catch(() => null);
  if (!HIGHWAY_PLAN.version || !text || sha256(Buffer.from(text, "utf8")) !== HIGHWAY_PLAN.sha256)
    throw new Error("План фонарей вдоль трасс повреждён — переустановите Astral.");
  return JSON.parse(text);
}

/** Строка плана — в место: порядок полей — `scripts/prepare-highway-lights.mjs`. */
function rowOf([host, x10, y10, z10, cls, side, tier, facing, chain, k]) {
  return { host, x: x10 / 10, y: y10 / 10, z: z10 / 10, cls: HIGHWAY_CLASSES[cls], side, tier, facing, chain, k, x10, y10 };
}

/**
 * Что встанет при работе: `{ hosts: Map<имя, { name, at, entities }>, poles, lights, perModel }`. Без включённых
 * выключателей — пусто. `lights` — число ламп на модель из описи плана (по моделям).
 */
export function highwaySelection(plan, input) {
  const section = normalizeHighwaySection(input);
  const hosts = new Map();
  const perModel = {};
  if (!highwayChanged(section) || !plan) return { hosts, poles: 0, lights: 0, perModel };
  const rows = plan.rows.map(rowOf);
  let poles = 0;
  let lights = 0;
  for (const at of highwayChoose(section, rows)) {
    const row = rows[at];
    const [name, address] = plan.hosts[row.host] || [];
    if (!name) continue;
    const model = highwayModelAt(section, row.chain);
    if (!hosts.has(name)) hosts.set(name, { name, at: address, entities: [], lodLights: [], lights: 0 });
    const host = hosts.get(name);
    host.entities.push(highwayEntity(section, row, model));
    /* Огонь вдали столба (`highwayLodLight`): номер — порядок столба в работе, из него хеш огня. */
    host.lodLights.push(highwayLodLight(row, model, poles));
    host.lights += HIGHWAY_PLAN.lights?.[model] || 0;
    perModel[model] = (perModel[model] || 0) + 1;
    poles += 1;
    lights += HIGHWAY_PLAN.lights?.[model] || 0;
  }
  return { hosts, poles, lights, perModel };
}

/**
 * Карты со столбами для пакета фонарей: `reader` — чтение архивов игры (`createGameReader`), `out` — папка. Возвращает
 * `{ files: [{ name, source }], poles, lights, maps, missing, lodLights }`; карта, которой нет у игрока, пропускается и
 * называется в `missing` (её столбы не встают, остальные ждут). `lodLights` — огни вдали (`highwayLodLight`) только тех
 * столбов, что встали: у столба, которого в игре нет, огня на горизонте быть не должно.
 */
export async function buildHighwayFiles({ reader, project, out, plan = null }) {
  const section = normalizeHighwaySection(project?.highway ?? project);
  if (!highwayChanged(section)) return { files: [], poles: 0, lights: 0, maps: 0, missing: [] };
  const selection = highwaySelection(plan || (await openHighwayPlan()), section);
  await fs.mkdir(out, { recursive: true });
  const files = [];
  const missing = [];
  const lodLights = [];
  let poles = 0;
  let lights = 0;
  for (const host of [...selection.hosts.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const original = await reader.read(host.at).catch(() => null);
    if (!original) {
      missing.push(host.name);
      continue;
    }
    let bytes = null;
    try {
      bytes = appendMapEntities(original, host.entities);
    } catch {
      bytes = null;
    }
    if (!bytes) {
      missing.push(host.name);
      continue;
    }
    const source = path.join(out, host.name);
    await fs.writeFile(source, bytes);
    files.push({ name: host.name, source });
    poles += host.entities.length;
    lights += host.lights;
    lodLights.push(...host.lodLights);
  }
  return { files, poles, lights, maps: files.length, missing, lodLights };
}

/**
 * Огни вдали столбов без сборки карт (пересборка патча из библиотеки: пакет фонарей движок держит сам, а огни вдали едут
 * файлами `update.rpf`). Места те же, что у `buildHighwayFiles`, а столб без своей карты у игрока огня не получает:
 * наличие карты — по чтению (`reader.read`), как там. Выключатели не включены — пусто.
 */
export async function highwayLodLights({ reader, project, plan = null }) {
  const section = normalizeHighwaySection(project?.highway ?? project);
  if (!highwayChanged(section)) return [];
  const selection = highwaySelection(plan || (await openHighwayPlan()), section);
  const lights = [];
  for (const host of [...selection.hosts.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)))
    if (await reader.read(host.at).catch(() => null)) lights.push(...host.lodLights);
  return lights;
}
