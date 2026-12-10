/*
 * Полицейская машина кадра «Проблесковые маячки»: GLB и опись из `police_hi.yft`
 * и её листов в игре игрока, плюс запись маячков этой машины, как в игре.
 *
 * `police` (Vapid Stanier) есть в любой GTA V (x64e.rpf), и берёт она запись
 * 13 (carvariations: sirenSettings 13). Кузов — один к одному: лист ливреи
 * `police_new2` на белой краске (carvariations police: цвета 134 «Pure White»).
 * Стёкла маячка — их листы, а свет и ореол — из записи: так же делает игра.
 *
 * Огни делятся по костям `siren1…siren20`: сшитые сетки — по главной кости
 * первой вершины треугольника. Стекло (шейдер огней) у кости N — сетка
 * `lamp_N`, прочее на этой кости (отражатель прожектора) — `part_N`: кадр
 * мигает стёклами и крутит отражатели.
 *
 * Запись маячков берётся из живого update.rpf, и из неё возвращаются штатные
 * значения по записке Astral: кадр всегда показывает работу поверх игры, а не
 * поверх прежней установки.
 */

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { inflateResource } from "@modovik/native-rs";
import { writeGlb } from "@modovik/rage-drawable/glb";
import { keysFromDirectory } from "@modovik/rpf7/node";
import { readVehicle, decodeTextureRef } from "@modovik/rage-drawable";
import {
  VEHICLE_SIRENS_BASE_ENTRY,
  VEHICLE_SIRENS_NOTE_ENTRY,
} from "@modovik/ptfx-studio/vehicle-sirens.js";
import {
  archiveKeysDirectory,
  provisionArchiveSupport,
} from "./loader-provisioner.js";
import { createGameReader } from "./optimization-layers.js";
import { carRole, vehicleFrameParts } from "./wheel-smoke-car.js";
import {
  parseSirenFile,
  readSirenNote,
  restoreSirenFile,
} from "./vehicle-sirens-files.js";

export const VEHICLE_SIRENS_GAME_CAR = Object.freeze({
  model: "police",
  name: "Vapid Stanier (LSPD)",
  archive: "x64e.rpf",
  folder: "levels/gta5/vehicles.rpf",
  /* Запись маячков этой машины: carvariations police → sirenSettings 13. */
  siren: 13,
});

/* Краска кузова police: carvariations `colors` 134, 134 — «Pure White», в таблице цветов carcols — чистый белый. */
const PAINT = "#ffffff";

const BUILDER_VERSION = 1;
const SHEET_MAX_SIZE = 1024;
const GLB_LIMIT_BYTES = 48 * 1024 * 1024;
const CACHE_FOLDER = "vehicle-sirens-car";

const REASON_NO_GAME = "Подключите GTA V: машина кадра берётся из вашей игры.";
const REASON_NO_MODEL = "Полицейской машины police нет в вашей игре.";
const REASON_NO_SIRENS =
  "Настройки маячков в update.rpf вашей игры не прочитались.";
const REASON_TOO_BIG = "Машина из игры слишком велика для кадра.";

const unavailable = (reason) => ({ status: "unavailable", reason });
const inflateRaw = (bytes, size) => inflateResource(bytes, size);
const {
  Box,
  toGame,
  measureWheel,
  groundOrigin,
  placeWheels,
  reachBounds,
  collectSheets,
  encodeSheet,
  isFlatSheet,
} = vehicleFrameParts;

/* ---------- материалы ---------- */

/* Краска берёт лист ливреи (кроме плоских листов блеска), стекло — свой лист с прозрачностью, остальное — как у дрифт-машины. */
const TEXTURED = new Set([
  "paint",
  "trim",
  "interior",
  "lights",
  "lamp",
  "glass",
  "badge",
  "decal",
  "tyre",
  "rim",
]);
const WITH_ALPHA = new Set(["badge", "decal", "glass"]);
const BLEND = new Set(["glass", "badge", "decal"]);

const FLAT_COLOURS = Object.freeze({
  paint: PAINT,
  trim: "#1a1a1c",
  interior: "#202022",
  glass: "#0c1214",
  lights: "#f2efe6",
  lamp: "#f2efe6",
  badge: "#b9b9b9",
  decal: "#ffffff",
  tyre: "#131314",
  rim: "#b9bdc3",
});

const sheetOf = (material) =>
  String(material?.textures?.diffuse || "").toLowerCase();

class Materials {
  list = [];
  images = [];
  #sheets;
  #index = new Map();
  #imageIndex = new Map();

  constructor(sheets) {
    this.#sheets = sheets;
  }

  async #image(sheet, withAlpha) {
    const key = `${sheet}|${withAlpha}`;
    if (!this.#imageIndex.has(key)) {
      let at = null;
      try {
        const ref = this.#sheets.get(sheet);
        const decoded = ref?.complete
          ? decodeTextureRef(ref, { maxSize: SHEET_MAX_SIZE })
          : null;
        if (decoded?.rgba)
          at = this.images.push(await encodeSheet(decoded, withAlpha)) - 1;
      } catch {
        at = null;
      }
      this.#imageIndex.set(key, at);
    }
    return this.#imageIndex.get(key);
  }

  async index(material, role) {
    const sheet = sheetOf(material);
    const textured = TEXTURED.has(role) && sheet !== "" && !isFlatSheet(sheet);
    const key = `${role}|${textured ? sheet : ""}`;
    if (!this.#index.has(key)) {
      const image = textured
        ? await this.#image(sheet, WITH_ALPHA.has(role))
        : null;
      this.#index.set(
        key,
        this.list.push({
          name: textured ? `${role}_${sheet}` : role,
          ...(image === null ? {} : { baseColorTexture: image }),
          alphaMode: BLEND.has(role) ? "BLEND" : "OPAQUE",
          doubleSided: role === "glass",
          extras: {
            role,
            colour: FLAT_COLOURS[role],
            textured: image !== null,
          },
        }) - 1,
      );
    }
    return this.#index.get(key);
  }
}

/* ---------- деление по костям ---------- */

const SIREN_BONE = /^siren(\d{1,2})$/i;

/* Номер кости `sirenN` треугольника: у сшитой сетки — главная кость первой вершины, у жёсткой — кость части. */
function sirenOfTriangle(mesh, bones, firstVertex) {
  let bone = mesh.boneIndex;
  if (mesh.skin) {
    const { weights, joints } = mesh.skin;
    let best = 0;
    for (let slot = 1; slot < 4; slot += 1)
      if (weights[firstVertex * 4 + slot] > weights[firstVertex * 4 + best])
        best = slot;
    bone = joints[firstVertex * 4 + best];
  }
  const match = SIREN_BONE.exec(bones[bone]?.name || "");
  return match ? Number(match[1]) : 0;
}

/** Треугольники сетки по сиренам: `Map<номер (0 — не сирена), индексы>`. */
export function splitBySirenBone(mesh, bones) {
  const groups = new Map();
  for (let at = 0; at + 2 < mesh.indices.length; at += 3) {
    const siren = sirenOfTriangle(mesh, bones, mesh.indices[at]);
    let list = groups.get(siren);
    if (!list) groups.set(siren, (list = []));
    list.push(mesh.indices[at], mesh.indices[at + 1], mesh.indices[at + 2]);
  }
  return groups;
}

/* Вершины только этих треугольников, в осях игры и от начала машины. */
function gameGeometry(mesh, triangles, origin, box) {
  const remap = new Map();
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = triangles.map((vertex) => {
    let next = remap.get(vertex);
    if (next === undefined) {
      next = remap.size;
      remap.set(vertex, next);
      const point = toGame(
        mesh.positions[vertex * 3],
        mesh.positions[vertex * 3 + 1],
        mesh.positions[vertex * 3 + 2],
      );
      const placed = origin
        ? point.map((value, axis) => value - origin[axis])
        : point;
      box?.grow(placed);
      positions.push(...placed);
      if (mesh.normals)
        normals.push(
          ...toGame(
            mesh.normals[vertex * 3],
            mesh.normals[vertex * 3 + 1],
            mesh.normals[vertex * 3 + 2],
          ),
        );
      if (mesh.uvs) uvs.push(mesh.uvs[vertex * 2], mesh.uvs[vertex * 2 + 1]);
    }
    return next;
  });
  return {
    positions: Float32Array.from(positions),
    ...(mesh.normals ? { normals: Float32Array.from(normals) } : {}),
    ...(mesh.uvs ? { uvs: Float32Array.from(uvs) } : {}),
    indices: Uint16Array.from(indices),
  };
}

const thousandths = (value) => Math.round(value * 1000) / 1000;

/** Точки костей `siren1…siren20` в метрах кадра: `[{ index, position }]`. */
export function sirenBonePositions(bones, origin) {
  return bones
    .map((bone) => ({ match: SIREN_BONE.exec(bone.name || ""), bone }))
    .filter(({ match, bone }) => match && bone.matrix?.length)
    .map(({ match, bone }) => ({
      index: Number(match[1]),
      position: [12, 13, 14].map((cell, axis) =>
        thousandths(bone.matrix[cell] - origin[axis]),
      ),
    }))
    .sort((left, right) => left.index - right.index);
}

/** GLB и опись машины с маячками из `.yft` и словарей текстур. */
export async function buildSirenCar({ model, dictionaries = [] }) {
  const vehicle = readVehicle(model, { inflateRaw, skin: true });
  if (!vehicle.wheel) throw new Error("У машины в игре нет модели колеса.");
  if (vehicle.wheels.length !== 4)
    throw new Error("У машины в игре не четыре колеса.");
  const size = measureWheel(vehicle);
  const origin = groundOrigin(vehicle, size.radius);
  const materials = new Materials(collectSheets(vehicle, dictionaries));
  const bones = vehicle.body.bones || [];
  const bodyBox = new Box();
  const meshes = [];
  let paint = false;
  let lamps = 0;
  for (const mesh of vehicle.body.meshes) {
    const role = carRole(mesh.material);
    for (const [siren, triangles] of splitBySirenBone(mesh, bones)) {
      const lamp = siren > 0 && role === "lights";
      const as = lamp ? "lamp" : role;
      if (as === "paint") paint = true;
      if (lamp) lamps += 1;
      meshes.push({
        name: siren > 0 ? `${lamp ? "lamp" : "part"}_${siren}` : "body",
        ...gameGeometry(mesh, triangles, origin, bodyBox),
        material: await materials.index(mesh.material, as),
      });
    }
  }
  if (!paint)
    throw new Error("У машины игры не нашлось кузова — модель другая?");
  if (!lamps) throw new Error("У машины игры не нашлось стёкол маячка.");
  const sirens = sirenBonePositions(bones, origin);
  for (const mesh of vehicle.wheel.meshes) {
    const all = Array.from(mesh.indices);
    meshes.push({
      name: "wheel",
      ...gameGeometry(mesh, all, null, null),
      material: await materials.index(
        mesh.material,
        carRole(mesh.material, { wheel: true }),
      ),
    });
  }
  const wheels = placeWheels(vehicle, origin, size);
  const bounds = reachBounds(bodyBox, wheels, size);
  const glb = writeGlb({
    meshes,
    materials: materials.list,
    images: materials.images,
    name: VEHICLE_SIRENS_GAME_CAR.model,
  });
  return { glb, wheels, bounds, sirens };
}

/* ---------- запись маячков этой машины ---------- */

/** Запись `id` из штатного carcols.ymt игры: из живого по записке возвращены значения игры. */
export async function readStockSirenEntry(game, id) {
  const live = await game.read(`update:${VEHICLE_SIRENS_BASE_ENTRY}`);
  if (!live) return null;
  const noteBytes = await game
    .read(`update:${VEHICLE_SIRENS_NOTE_ENTRY}`)
    .catch(() => null);
  const record = noteBytes
    ? readSirenNote(Buffer.from(noteBytes)).files[VEHICLE_SIRENS_BASE_ENTRY]
    : null;
  const stock = record
    ? restoreSirenFile(Buffer.from(live), record).bytes
    : Buffer.from(live);
  return parseSirenFile(stock).entries.find((entry) => entry.id === id) || null;
}

/* ---------- чтение и кэш ---------- */

const assembling = new Map();
const viewOf = (entry) =>
  new Uint8Array(entry.buffer, entry.byteOffset, entry.byteLength);
const copyOf = (view) =>
  view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength);

const defaultTools = () => ({
  archiveSupport: provisionArchiveSupport,
  openGame: async (root, keysDirectory) =>
    createGameReader(root, await keysFromDirectory(keysDirectory || "")),
  buildCar: buildSirenCar,
});

function stampOf(gameRoot, label) {
  return fs.stat(path.join(gameRoot, ...label.split("/"))).then(
    (info) => `${label}:${info.size}:${Math.round(info.mtimeMs)}`,
    () => `${label}:-`,
  );
}

async function readCache(paths) {
  const stored = await Promise.all([
    fs.readFile(paths.glb),
    fs.readFile(paths.meta, "utf8"),
  ]).catch(() => null);
  if (!stored) return null;
  try {
    return { glb: copyOf(stored[0]), car: JSON.parse(stored[1]) };
  } catch {
    return null;
  }
}

async function storeCar(paths, glb, car) {
  try {
    await fs.mkdir(paths.directory, { recursive: true });
    for (const name of await fs.readdir(paths.directory))
      if (!name.startsWith(`${paths.name}.`))
        await fs.rm(path.join(paths.directory, name)).catch(() => {});
    await fs.writeFile(paths.glb, glb);
    await fs.writeFile(paths.meta, JSON.stringify(car));
  } catch {
    // Кэш не записался (диск, права): машина уже собрана — отдаём её, в следующий раз соберётся снова.
  }
}

async function buildFromGame(game, tools, paths) {
  const car = VEHICLE_SIRENS_GAME_CAR;
  const read = (at) => game.read(at).catch(() => null);
  const folder = `${car.archive}:${car.folder}`;
  const model =
    (await read(`${folder}/${car.model}_hi.yft`)) ||
    (await read(`${folder}/${car.model}.yft`));
  if (!model) return unavailable(REASON_NO_MODEL);
  const dictionaries = [];
  /* Свои словари, затем родители по `txdRelationships` vehicles.meta: police → vehicles_poltax_interior → vehshare. */
  for (const name of [
    `${car.model}+hi.ytd`,
    `${car.model}.ytd`,
    "vehicles_poltax_interior.ytd",
    "vehshare.ytd",
  ]) {
    const entry = await read(`${folder}/${name}`);
    if (entry) dictionaries.push(viewOf(entry));
  }
  const built = await tools.buildCar({ model: viewOf(model), dictionaries });
  if (built.glb.byteLength > GLB_LIMIT_BYTES)
    return unavailable(REASON_TOO_BIG);
  const description = {
    model: car.model,
    name: car.name,
    wheels: built.wheels,
    bounds: built.bounds,
    sirens: built.sirens,
  };
  await storeCar(paths, built.glb, description);
  return { glb: copyOf(built.glb), car: description };
}

async function assemble(input, stateDir, tools) {
  const root = input.gameRoot;
  const stamp = await stampOf(root, VEHICLE_SIRENS_GAME_CAR.archive);
  const key = createHash("sha256")
    .update(
      JSON.stringify([
        BUILDER_VERSION,
        VEHICLE_SIRENS_GAME_CAR.model,
        root.toLowerCase(),
        stamp,
      ]),
    )
    .digest("hex")
    .slice(0, 32);
  const directory = path.join(stateDir || os.tmpdir(), CACHE_FOLDER);
  const name = `${VEHICLE_SIRENS_GAME_CAR.model}-${key}`;
  const paths = {
    directory,
    name,
    glb: path.join(directory, `${name}.glb`),
    meta: path.join(directory, `${name}.json`),
  };

  const keys = await archiveKeysDirectory({
    keys: input.keys,
    stateDir,
    provision: tools.archiveSupport,
  });
  const game = await tools.openGame(root, keys);
  try {
    await game.verify?.();
    const entry = await readStockSirenEntry(
      game,
      VEHICLE_SIRENS_GAME_CAR.siren,
    ).catch(() => null);
    if (!entry) return unavailable(REASON_NO_SIRENS);
    const cached = await readCache(paths);
    const car = cached || (await buildFromGame(game, tools, paths));
    if (car.status === "unavailable") return car;
    return {
      status: "ready",
      glb: car.glb,
      car: car.car,
      entry,
      ...(cached ? { cached: true } : {}),
    };
  } finally {
    await game.close?.();
  }
}

/**
 * Машина кадра с маячками: `{ status: "ready", glb, car: { model, name, wheels,
 * bounds, sirens }, entry }` или `{ status: "unavailable", reason }`.
 */
export async function readVehicleSirensCar(input, stateDir, tools = {}) {
  const t = { ...defaultTools(), ...tools };
  const gameRoot = String(input?.gameRoot || "").trim();
  if (!gameRoot || !path.isAbsolute(gameRoot))
    return unavailable(REASON_NO_GAME);
  const key = `${gameRoot.toLowerCase()}|${stateDir || ""}`;
  if (!assembling.has(key))
    assembling.set(
      key,
      assemble({ ...input, gameRoot }, stateDir, t).finally(() =>
        assembling.delete(key),
      ),
    );
  return assembling.get(key);
}
