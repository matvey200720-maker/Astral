/*
 * Набор из помещений, что стыкуются порталами (залы казино), — одной сценой кадра (слово владельца 01.12.2026: открыл казино — загружено всё,
 * из лобби можно пролететь в зал за дверьми). Каждое помещение переносится местом своего экземпляра из карты в оси главного помещения
 * (первое в списке интерьера): у главного свет и стартовый вид прежние. Номер вещи в общей сцене — начало помещения плюс её номер там, и
 * ключи работы остаются прежними (`<номер>` и `<помещение>:<номер>`): окно переводит их по таблице помещений.
 */

import { turned } from "./meta.js";

export { joinedPlaces, WHOLE_REACH } from "./meta.js";

const hex = (value) => (value >>> 0).toString(16).padStart(8, "0");

/* Произведение кватернионов (x, y, z, w): сначала поворот `b`, потом `a`. */
const multiply = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const conjugate = ([x, y, z, w]) => [-x, -y, -z, w];
const unit = (q) => {
  const length = Math.hypot(...q) || 1;
  return q.map((value) => value / length);
};

/**
 * Перенос из осей помещения `place` в оси главного `main` (`{ position, rotation }` из карты; поворот экземпляра прямой, как у `turned`):
 * `{ position, rotation }`, точка помещения встаёт в `turned(rotation, точка) + position`.
 */
export function roomShift(main, place) {
  const back = conjugate(unit(main.rotation));
  return {
    rotation: unit(multiply(back, unit(place.rotation))),
    position: turned(back, [0, 1, 2].map((k) => place.position[k] - main.position[k])),
  };
}

export const shiftPoint = (shift, point) => turned(shift.rotation, point).map((value, k) => value + shift.position[k]);

/* У вещи в файле поворот обратный настоящему (`placementTransform` его обращает): настоящий q⁻¹ получает сверху перенос, в файле — q·перенос⁻¹. */
export const shiftEntityRotation = (shift, q) => unit(multiply(q, conjugate(shift.rotation)));

/* Взгляд глаза после переноса: куда смотрел в помещении, туда же и в общих осях (взгляд — `(sin yaw, cos yaw)`). */
const shiftEye = (shift, eye) => {
  const look = turned(shift.rotation, [Math.sin(eye.yaw || 0), Math.cos(eye.yaw || 0), 0]);
  return { eye: shiftPoint(shift, eye.eye), yaw: Math.atan2(look[0], look[1]), pitch: eye.pitch || 0 };
};

/* Сколько номеров вещей занимает помещение: свои, наборы и добавленные. */
const countOf = (plan) => Math.max(plan.report.base || 0, ...plan.scene.entities.map((row) => row[0] + 1), ...(plan.report.added || []).map((index) => index + 1), 0);

const SUMMED = ["entities", "noModel", "sheets", "noSheet", "notDrawn", "addedNoModel", "shell", "things"];

const millimetres = (value) => Math.round(value * 1000) / 1000;
const movedPoint = (shift, point) => shiftPoint(shift, point).map(millimetres);
/* Рамка комнаты в общих осях: рамка по восьми перенесённым углам (поворот помещения может быть любым — берётся с запасом). */
const movedBox = (shift, min, max) => {
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => movedPoint(shift, [n & 1 ? max[0] : min[0], n & 2 ? max[1] : min[1], n & 4 ? max[2] : min[2]]));
  return [0, 1].map((side) => [0, 1, 2].map((k) => (side ? Math.max : Math.min)(...corners.map((corner) => corner[k]))));
};

const PASSAGE_REACH = 0.5;
const middle = (corners) => [0, 1, 2].map((k) => corners.reduce((sum, corner) => sum + corner[k], 0) / corners.length);

/*
 * Проход между помещениями набора записан дважды: у каждого свой портал на улицу в той же точке. Для отсечения улица в таком портале — это
 * комната соседа. `doors` — `[из, в, углы]` в общих осях, `owner[i]` — помещение двери, `limbo` — комнаты улицы по помещениям.
 */
function linkPassages(doors, owner, limbo) {
  const streets = new Set(limbo);
  const sides = doors.map((door) => (door && (streets.has(door[0]) || streets.has(door[1])) ? { centre: middle(door[2]), room: streets.has(door[0]) ? door[1] : door[0] } : null));
  return doors.map((door, at) => {
    const mine = sides[at];
    if (!mine) return door;
    const partner = sides.find((other, k) => other && owner[k] !== owner[at] && !streets.has(other.room) && Math.hypot(...[0, 1, 2].map((a) => other.centre[a] - mine.centre[a])) <= PASSAGE_REACH);
    return partner ? [mine.room, partner.room, door[2]] : door;
  });
}

/**
 * Планы помещений (`planProjectScene`) одним планом: `rooms` — `[{ hash, plan, shift }]`, главное первым (его перенос — тождество). Модели и
 * листы, что берут несколько помещений, — по разу. Ответ — как у `planProjectScene` плюс `table` (помещение, начало номеров, сколько их, своих,
 * отчёт помещения, перенос и глаз помещения в общих осях).
 */
export function mergePlans(rooms) {
  const files = [];
  const slots = new Map();
  const slotOf = (address) => {
    if (!slots.has(address)) {
      slots.set(address, files.length);
      files.push(address);
    }
    return slots.get(address);
  };
  const textures = [];
  const rows = new Map();
  const models = [];
  const entities = [];
  const items = [];
  const sceneRooms = [];
  const portals = [];
  const openings = [];
  const boxes = [];
  const doors = [];
  const owner = [];
  const limbo = [];
  const report = { noModelBy: {}, added: [] };
  const table = [];
  let base = 0;
  let roomsBase = 0;
  let portalsBase = 0;
  for (const { hash, plan, shift } of rooms) {
    const rowMap = plan.scene.textures.map(([slot, name, colour, mark]) => {
      const address = plan.files[slot];
      const key = `${address}|${name}`;
      if (!rows.has(key)) {
        rows.set(key, textures.length);
        textures.push(mark ? [slotOf(address), name, colour, mark] : [slotOf(address), name, colour]);
      } else if (!mark) {
        /* Лист штатной модели общий, только если он общий во всех помещениях (`scene.js`, `stockShared`). */
        textures[rows.get(key)].length = 3;
      }
      return rows.get(key);
    });
    plan.scene.models.forEach((lookup, slot) => {
      if (!lookup) return;
      const merged = (models[slotOf(plan.files[slot])] ||= {});
      for (const [name, row] of Object.entries(lookup)) if (!(name in merged)) merged[name] = rowMap[row];
    });
    for (const [index, slot, px, py, pz, qx, qy, qz, qw, scaleXY, scaleZ, tint, flags, room, portal] of plan.scene.entities)
      entities.push([
        base + index,
        slotOf(plan.files[slot]),
        ...shiftPoint(shift, [px, py, pz]),
        ...shiftEntityRotation(shift, [qx, qy, qz, qw]),
        scaleXY,
        scaleZ,
        tint,
        flags,
        Number.isInteger(room) && room >= 0 ? roomsBase + room : room,
        Number.isInteger(portal) && portal >= 0 ? portalsBase + portal : portal,
      ]);
    for (const item of plan.interior.items) items.push({ ...item, index: base + item.index });
    for (const room of plan.scene.rooms) sceneRooms.push({ ...room, index: roomsBase + room.index });
    for (const portal of plan.portals)
      portals.push({
        room: roomsBase + portal.room,
        corners: portal.corners.map((corner) => shiftPoint(shift, corner).map((value) => Math.round(value * 1000) / 1000)),
      });
    for (const corners of plan.openings || []) openings.push(corners.map((corner) => movedPoint(shift, corner)));
    limbo.push(roomsBase);
    for (const [room, min, max] of plan.cells?.boxes || []) boxes.push([roomsBase + room, ...movedBox(shift, min, max)]);
    /* Номер двери — номер портала вещи в общей сцене (`portalsBase`), поэтому по одной на каждый портал помещения. */
    for (let k = 0; k < (plan.mloPortals || 0); k += 1) {
      const door = plan.cells?.doors?.[k];
      doors.push(door ? [roomsBase + door[0], roomsBase + door[1], door[2].map((corner) => movedPoint(shift, corner))] : null);
      owner.push(table.length);
    }
    for (const name of SUMMED) report[name] = (report[name] || 0) + (plan.report[name] || 0);
    for (const [name, count] of Object.entries(plan.report.noModelBy || {})) report.noModelBy[name] = (report.noModelBy[name] || 0) + count;
    for (const index of plan.report.added || []) report.added.push(base + index);
    if (plan.report.addedShownOnly) report.addedShownOnly = true;
    const count = countOf(plan);
    /* Что окно говорит про помещение (модели без файла, добавки) — его же отчётом, номера добавок в общей сцене. */
    const own = {
      noModel: plan.report.noModel || 0,
      noModelBy: plan.report.noModelBy || {},
      added: (plan.report.added || []).map((index) => base + index),
      /* Вещи самого помещения с наборами — без добавок: по ним «Предметы» отличают свои вещи. */
      base: plan.report.base || 0,
    };
    table.push({ room: hex(hash), base, count, own: plan.report.own || 0, report: own, shift, eye: shiftEye(shift, plan.eye) });
    base += count;
    roomsBase += plan.scene.rooms.length;
    portalsBase += plan.mloPortals || 0;
  }
  const main = rooms[0].plan;
  return {
    scene: { entities, models, textures, rooms: sceneRooms },
    files,
    interior: { items, surfaces: {} },
    eye: table[0].eye,
    read: main.read,
    /* `own` и `base` — главного помещения (как у одного); у каждого помещения свои — в таблице. */
    report: { ...report, own: main.report.own, base: main.report.base },
    portals,
    openings,
    cells: { boxes, doors: linkPassages(doors, owner, limbo), limbo },
    table,
  };
}
