/*
 * Формат петель эффектов `fx-loops` v1 (`docs/fx-loops.md`): живая плита GTA V (кадры цвета и глубины) под эффектом, который рисует наш движок. Здесь —
 * договор в коде: разбор и проверка `loop.json` и манифеста набора. Пакет чистый: ни DOM, ни Node, только данные. Размеры картинок
 * (1920×1080 / 640×360 / 480×270) проверяет скрипт сборки набора (`scripts/fx-loops-manifest.mjs`) по самим файлам, а не разбор: синтетические
 * петли для тестов нарисованы мелко.
 */
import { BONES, DISTANCES, HIT_BONES, SCENE_ID, TARGET_KINDS, WEAPON_CLASSES } from "@modovik/fx-scenes/format.js";
import { DEFAULT_LOOP_WEAPON_GROUP, loopWeaponGroup } from "./weapon-groups.js";

export const FORMAT_VERSION = "v2";
/** Кодировка глубины петли: u16 линейно по `far`, `depth.bin` (`depth-codec.js`). */
export const LOOP_DEPTH_ENCODING = "u16-linear-z";
export const SCHEMA = 1;
export const FPS = 60;

/* `aim` — стрельба для прицела; `walk` — игрок идёт по улице, камера двигается с ним (мини-карта). */
export const MODES = Object.freeze(["tracer", "hit", "kill", "screen-hit", "aim", "walk"]);
export const VIEWS = Object.freeze(["side", "third", "victim", "first"]);
export const MODE_VIEWS = Object.freeze({
  tracer: Object.freeze(["side", "third"]),
  hit: Object.freeze(["side", "third", "victim"]),
  kill: Object.freeze(["side", "third"]),
  "screen-hit": Object.freeze(["third", "first"]),
  aim: Object.freeze(["third", "first"]),
  walk: Object.freeze(["third", "first"]),
});
/* Режимы, где ракурс обязателен: у остальных нет поля = вид сбоку. */
const VIEW_REQUIRED = Object.freeze(["screen-hit", "aim", "walk"]);
export const SURFACES = Object.freeze(["ped", "wall", "ground"]);
export { DISTANCES, HIT_BONES };
const DISTANCE_VIEWS = Object.freeze(["third", "victim"]);

/* Размеры по договору: большая плита (полный предпросмотр, мастерская), малая (карточка), глубина. */
export const LOOP_SIZES = Object.freeze({ full: Object.freeze({ width: 1920, height: 1080, dir: "1920" }), card: Object.freeze({ width: 640, height: 360, dir: "640" }) });
export const DEPTH_SIZE = Object.freeze({ width: 240, height: 135 });
/* 12 с при 60 к/с: петля «покой → очередь → покой» с магазином карабина идёт 7–10 с. */
export const FRAME_COUNT_MAX = 720;
/* Без оружия («none») — только у прогулки: петля с HUD для мини-карты, руки пустые. */
export const loopWeaponClassOk = (mode, weaponClass) => WEAPON_CLASSES.includes(weaponClass) || (mode === "walk" && weaponClass === "none");
/* Цели веса на петлю (решение лида 1, 05.12): карточка и полный предпросмотр, МБ. */
export const WEIGHT_TARGET_MB = Object.freeze({ card: 3, full: 25 });
/* Исключение лида 1 (06.12): у aim с cameraMoves глубина поворотной камеры тяжелее (~1.6 МБ), карточке можно до 4.5 МБ. Полный — как у всех. */
export const WEIGHT_TARGET_CAMERA_MOVES_MB = Object.freeze({ card: 4.5, full: 25 });
export const weightTargetOf = (loop, limits = WEIGHT_TARGET_MB) => (loop?.cameraMoves === true && limits === WEIGHT_TARGET_MB ? WEIGHT_TARGET_CAMERA_MOVES_MB : limits);

export const LOOP_ID = SCENE_ID;
const SHA256 = /^[0-9a-f]{64}$/;
const COLOR_FILE = /^color-(1920|640)\.ivf$/;

export class FxLoopError extends Error {
  constructor(what, problems) {
    super(`${what}: ${problems.map((item) => `${item.path} — ${item.message}`).join("; ")}`);
    this.name = "FxLoopError";
    this.problems = problems;
  }
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const finite = (value) => typeof value === "number" && Number.isFinite(value);
const isVector = (value, length) => Array.isArray(value) && value.length === length && value.every(finite);

/** Ракурс петли: у `tracer` / `hit` / `kill` без поля — вид сбоку; у остальных режимов `null`, если его нет. */
export function viewOf(item) {
  if (item?.view && VIEWS.includes(item.view)) return item.view;
  return item && !VIEW_REQUIRED.includes(item.mode) ? "side" : null;
}

/** Папка петли внутри набора: `<mode>/<id>`. */
export const loopPath = ({ mode, id }) => `${mode}/${id}`;
/** Имена файлов петли: цвет большой и малой плиты (IVF с VP9), глубина всех кадров одним файлом. */
export const colorFileName = (size) => `color-${LOOP_SIZES[size].dir}.ivf`;
export const DEPTH_FILE_NAME = "depth.bin";
export const depthFileName = () => DEPTH_FILE_NAME;
/** Постер петли: кадр, с которого окно начинает ролик (`docs/fx-loops.md`, §1.3). Необязателен: набор без него играет как раньше. */
export const POSTER_FILE_NAME = "poster.webp";
export const isLoopFileName = (name) => name === "loop.json" || name === DEPTH_FILE_NAME || name === POSTER_FILE_NAME || COLOR_FILE.test(String(name));
/** Обязательные файлы петли (число кадров на имена не влияет: кадры лежат внутри файлов). */
export function requiredLoopFiles() {
  return ["loop.json", colorFileName("full"), colorFileName("card"), DEPTH_FILE_NAME];
}
/** Вес петли по записи манифеста, МБ: карточке нужны малый цвет и глубина, полному предпросмотру — большой цвет и глубина. */
export function loopWeightMb(entry) {
  const mb = (name) => (entry.files?.[name]?.bytes ?? 0) / (1024 * 1024);
  const shared = mb(DEPTH_FILE_NAME) + mb("loop.json") + mb(POSTER_FILE_NAME);
  return { card: mb(colorFileName("card")) + shared, full: mb(colorFileName("full")) + shared, depth: mb(DEPTH_FILE_NAME), total: mb(colorFileName("card")) + mb(colorFileName("full")) + shared };
}

/* ---------------------------------------------------------------- проверки -- */

function checkAnchor(value, path, add, { dir = false, kind = false, bone = null } = {}) {
  if (!isObject(value)) return add(path, "нужен объект { world, screen, depthMeters }");
  if (!isVector(value.world, 3)) add(`${path}.world`, "три числа [x, y, z], метры мира GTA, Z вверх");
  if (!isVector(value.screen, 2)) add(`${path}.screen`, "два числа [u, v], экран от верхнего левого угла");
  if (!finite(value.depthMeters) || !(value.depthMeters > 0)) add(`${path}.depthMeters`, "положительное число, метры вдоль взгляда");
  if (dir && value.dir !== undefined && !(isVector(value.dir, 3) && Math.abs(Math.hypot(...value.dir) - 1) < 0.02)) add(`${path}.dir`, "единичный вектор [x, y, z]");
  if (kind && value.kind !== undefined && !TARGET_KINDS.includes(value.kind)) add(`${path}.kind`, `одно из ${TARGET_KINDS.join(", ")}`);
  if (bone && value.bone !== undefined && !bone.includes(value.bone)) add(`${path}.bone`, `одна из ${bone.join(", ")}`);
}

function checkBones(value, path, add) {
  if (!isObject(value)) return add(path, "объект { имя кости: { world, screen, depthMeters } }");
  for (const [name, bone] of Object.entries(value)) {
    if (!BONES.includes(name)) add(`${path}.${name}`, `кость из ${BONES.join(", ")}`);
    else checkAnchor(bone, `${path}.${name}`, add);
  }
}

function checkCamera(camera, path, add) {
  if (!isObject(camera)) return add(path, "объект { position, rot, fovV, far }");
  if (!isVector(camera.position, 3)) add(`${path}.position`, "три числа, метры");
  const rot = camera.rot;
  if (!isObject(rot) || ![rot.pitch, rot.roll, rot.yaw].every(finite) || (rot.order !== undefined && rot.order !== "ZXY")) add(`${path}.rot`, "{ pitch, roll, yaw }, градусы, порядок ZXY");
  if (!finite(camera.fovV) || !(camera.fovV > 1) || !(camera.fovV < 170)) add(`${path}.fovV`, "градусы, от 1 до 170");
  if (!finite(camera.far) || !(camera.far > 0)) add(`${path}.far`, "положительное число, метры");
  for (const key of ["near", "aspect"]) if (camera[key] !== undefined && !(finite(camera[key]) && camera[key] > 0)) add(`${path}.${key}`, "положительное число");
}

/**
 * Проверка `loop.json`. Возвращает `{ ok, problems, loop }`; `loop` — тот же объект с умолчаниями (`view`, `distance`, `bone`, `time`, `lighting`,
 * `fog`, `stockFx`, `hud`, `camera.aspect/near`, `death`), если замечаний нет.
 */
export function validateLoop(raw) {
  const problems = [];
  const add = (path, message) => problems.push({ path, message });
  if (!isObject(raw)) return { ok: false, problems: [{ path: "$", message: "нужен объект" }], loop: null };

  if (raw.schema !== SCHEMA) add("schema", `должно быть ${SCHEMA}`);
  if (typeof raw.id !== "string" || !LOOP_ID.test(raw.id)) add("id", "латиница, цифры, _ и -, до 64 знаков");
  const modeOk = MODES.includes(raw.mode);
  if (!modeOk) add("mode", `один из ${MODES.join(", ")}`);
  if (raw.view !== undefined && raw.view !== null && !VIEWS.includes(raw.view)) add("view", `один из ${VIEWS.join(", ")}`);
  else if (modeOk) {
    const allowed = MODE_VIEWS[raw.mode];
    if (raw.view != null && !allowed.includes(raw.view)) add("view", `для режима ${raw.mode}: ${allowed.join(" | ")}`);
    if (VIEW_REQUIRED.includes(raw.mode) && !allowed.includes(raw.view)) add("view", `для режима ${raw.mode}: ${allowed.join(" | ")}`);
  }
  if (raw.distance != null && !DISTANCES.includes(raw.distance)) add("distance", `один из ${DISTANCES.join(", ")}`);
  else if (raw.distance != null && raw.mode !== "hit") add("distance", "расстояние — только у режима hit");
  else if (raw.mode === "hit" && DISTANCE_VIEWS.includes(raw.view) && raw.distance == null) add("distance", `для hit от третьего лица и от лица жертвы: ${DISTANCES.join(" | ")}`);
  if (raw.mode === "hit") {
    if (!HIT_BONES.includes(raw.bone)) add("bone", `для режима hit: ${HIT_BONES.join(" | ")}`);
  } else if (raw.bone != null) add("bone", "кость петли — только у режима hit");

  const weapon = raw.weapon;
  if (!isObject(weapon)) add("weapon", "нужен объект { class, model }");
  else {
    if (!loopWeaponClassOk(raw.mode, weapon.class)) add("weapon.class", `один из ${WEAPON_CLASSES.join(", ")}${raw.mode === "walk" ? ", none" : ""}`);
    if (typeof weapon.model !== "string" || !weapon.model) add("weapon.model", "имя модели игры");
    if (weapon.name !== undefined && typeof weapon.name !== "string") add("weapon.name", "строка");
    if (weapon.scope !== undefined && typeof weapon.scope !== "boolean") add("weapon.scope", "true или false");
    if (weapon.rpm !== undefined && !(finite(weapon.rpm) && weapon.rpm > 0 && weapon.rpm < 3000)) add("weapon.rpm", "число от 1 до 3000");
  }
  if (raw.hud !== undefined && typeof raw.hud !== "boolean") add("hud", "true или false");
  /* `cameraMoves` (06.12): у aim камера в записи поворачивается (прицел уходит с манекена на стену и обратно), камера кадра — в `frames[i].camera`;
     общая `loop.camera` для проекции эффектов не годится. */
  if (raw.cameraMoves !== undefined && typeof raw.cameraMoves !== "boolean") add("cameraMoves", "true или false");
  else if (raw.cameraMoves === true && raw.mode !== "aim") add("cameraMoves", "поворот камеры — только у режима aim (у walk камера кадра и так своя)");
  const frameCameras = raw.mode === "walk" || (raw.mode === "aim" && raw.cameraMoves === true);

  if (raw.fps !== FPS) add("fps", `должно быть ${FPS}`);
  const count = raw.frameCount;
  const countOk = Number.isInteger(count) && count >= 2 && count <= FRAME_COUNT_MAX;
  if (!countOk) add("frameCount", `целое от 2 до ${FRAME_COUNT_MAX}`);
  if (countOk && !(finite(raw.durationMs) && Math.abs(raw.durationMs - (count * 1000) / FPS) <= 1000 / FPS)) add("durationMs", "frameCount / fps · 1000, допуск один кадр");
  if (countOk) {
    if (!Number.isInteger(raw.loopFrom) || raw.loopFrom < 0) add("loopFrom", "целое не меньше нуля");
    if (!Number.isInteger(raw.loopTo) || raw.loopTo > count) add("loopTo", "целое не больше frameCount");
    else if (Number.isInteger(raw.loopFrom) && raw.loopTo - raw.loopFrom < 2) add("loopTo", "цикл не короче двух кадров: loopTo > loopFrom + 1");
  }
  const resolution = raw.resolution;
  if (!isObject(resolution) || ![resolution.width, resolution.height].every((side) => Number.isInteger(side) && side >= 16 && side <= 8192)) add("resolution", "{ width, height } — целые от 16 до 8192");

  checkCamera(raw.camera, "camera", add);
  const depth = raw.depth;
  if (!isObject(depth) || depth.encoding !== LOOP_DEPTH_ENCODING || !finite(depth.far) || !(depth.far > 0) || ![depth.width, depth.height].every((side) => Number.isInteger(side) && side >= 2 && side <= 8192)) add("depth", `{ encoding: ${LOOP_DEPTH_ENCODING}, far > 0, width, height }`);

  if (raw.time != null && !(isObject(raw.time) && finite(raw.time.hour) && (raw.time.minute === undefined || finite(raw.time.minute)))) add("time", "{ hour, minute, weather }");
  const lighting = raw.lighting;
  if (lighting != null) {
    if (!isObject(lighting)) add("lighting", "объект");
    else if (!isObject(lighting.sun) || !isVector(lighting.sun.direction, 3) || !isVector(lighting.sun.color, 3) || !finite(lighting.sun.intensity)) add("lighting.sun", "{ direction[3], color[3], intensity }");
  }
  const fog = raw.fog;
  if (fog != null && (!isObject(fog) || !isVector(fog.color, 3) || !finite(fog.near) || !finite(fog.far) || !(fog.far > fog.near) || !finite(fog.density) || fog.density < 0 || fog.density > 1)) add("fog", "{ color[3], near, far > near, density от 0 до 1 }");
  if (raw.stockFx != null && !isObject(raw.stockFx)) add("stockFx", "объект: что от игры осталось на плите");

  /* Кадры. */
  const frames = raw.frames;
  if (!Array.isArray(frames)) add("frames", "нужен список кадров");
  else if (countOk && frames.length !== count) add("frames", `кадров ${frames.length}, frameCount ${count}`);
  else
    frames.forEach((frame, index) => {
      const here = `frames[${index}]`;
      if (!isObject(frame)) return add(here, "объект { i, tMs }");
      if (frame.i !== index) add(`${here}.i`, `должно быть ${index}`);
      if (!finite(frame.tMs) || Math.abs(frame.tMs - (index * 1000) / FPS) > 1.01) add(`${here}.tMs`, `≈ ${Math.round((index * 1000) / FPS)} мс (i · 1000 / fps)`);
      if (frame.muzzle != null) checkAnchor(frame.muzzle, `${here}.muzzle`, add, { dir: true });
      if (frame.bones != null) checkBones(frame.bones, `${here}.bones`, add);
      if (frame.aim != null && !(isObject(frame.aim) && typeof frame.aim.onPed === "boolean")) add(`${here}.aim`, "{ onPed: true|false, ped? }");
      if (frame.player != null && !(isObject(frame.player) && isVector(frame.player.world, 3) && finite(frame.player.heading))) add(`${here}.player`, "{ world[3], heading }");
      if (frame.camera != null) {
        if (!frameCameras) add(`${here}.camera`, "камера кадра — только у режима walk и у aim с cameraMoves");
        else checkCamera(frame.camera, `${here}.camera`, add);
      } else if (raw.cameraMoves === true) add(`${here}.camera`, "у aim с cameraMoves камера нужна каждому кадру");
    });

  /* Выстрелы. */
  const shots = raw.shots;
  if (!Array.isArray(shots)) add("shots", "нужен список выстрелов (может быть пустым у aim и walk)");
  else {
    let last = -1;
    shots.forEach((shot, index) => {
      const here = `shots[${index}]`;
      if (!isObject(shot)) return add(here, "объект { frame, tMs, from, to, surface }");
      if (!Number.isInteger(shot.frame) || shot.frame < 0 || (countOk && shot.frame >= count)) add(`${here}.frame`, "индекс кадра внутри петли");
      else {
        if (shot.frame < last) add(`${here}.frame`, "выстрелы идут по возрастанию кадра");
        last = shot.frame;
        if (Array.isArray(frames) && isObject(frames[shot.frame]) && finite(shot.tMs) && Math.abs(shot.tMs - frames[shot.frame].tMs) > 1.01) add(`${here}.tMs`, "совпадает с tMs кадра выстрела");
      }
      if (!finite(shot.tMs)) add(`${here}.tMs`, "миллисекунды");
      checkAnchor(shot.from, `${here}.from`, add, { dir: true });
      checkAnchor(shot.to, `${here}.to`, add);
      if (!SURFACES.includes(shot.surface)) add(`${here}.surface`, SURFACES.join(" | "));
      if (shot.bone !== undefined && !BONES.includes(shot.bone)) add(`${here}.bone`, `одна из ${BONES.join(", ")}`);
    });
    if (modeOk) {
      if (["tracer", "hit", "kill", "screen-hit"].includes(raw.mode) && !shots.length) add("shots", `для режима ${raw.mode} нужен хотя бы один выстрел`);
      if (raw.mode === "walk" && shots.length) add("shots", "у режима walk выстрелов нет");
      if (raw.mode === "tracer") shots.forEach((shot, index) => { if (shot?.surface === "ped") add(`shots[${index}].surface`, "у трассера след уходит в стену или землю: wall | ground"); });
      if (raw.mode === "hit")
        shots.forEach((shot, index) => {
          if (shot?.surface !== "ped") add(`shots[${index}].surface`, "у hit пуля попадает в человека: ped");
          if (shot?.bone !== undefined && shot.bone !== raw.bone) add(`shots[${index}].bone`, `кость выстрела должна совпадать с костью петли (${raw.bone})`);
        });
    }
  }

  /* Смерть: только kill. */
  if (raw.mode === "kill") {
    if (!isObject(raw.death) || !Number.isInteger(raw.death.frame) || raw.death.frame < 0 || (countOk && raw.death.frame >= count)) add("death.frame", "для режима kill: индекс кадра смерти внутри петли");
    /* Очередь не обрывается на смерти: ЛКМ зажата, последние пули игры уходят в упавшее тело. Смерть — после первого выстрела. */
    else if (Array.isArray(shots) && shots.length && raw.death.frame < shots[0].frame) add("death.frame", "смерть после первого выстрела");
  } else if (raw.death != null) add("death", "смерть — только у режима kill");

  if (problems.length) return { ok: false, problems, loop: null };
  const loop = {
    ...raw,
    view: raw.view ?? null,
    distance: raw.distance ?? null,
    bone: raw.bone ?? null,
    time: raw.time ?? null,
    lighting: raw.lighting ?? null,
    fog: raw.fog ?? null,
    stockFx: raw.stockFx ?? {},
    hud: raw.hud ?? false,
    cameraMoves: raw.cameraMoves ?? false,
    death: raw.death ?? null,
    weapon: { scope: false, ...raw.weapon },
    camera: { aspect: resolution.width / resolution.height, near: 0.15, ...raw.camera, rot: { ...raw.camera.rot, order: "ZXY" } },
  };
  return { ok: true, problems: [], loop };
}

function parseJson(what, source) {
  if (typeof source !== "string") return source;
  try {
    return JSON.parse(source);
  } catch (error) {
    throw new FxLoopError(what, [{ path: "$", message: `не JSON: ${error.message}` }]);
  }
}

/** Разбор `loop.json` (текст или объект). Бросает `FxLoopError`. */
export function parseLoop(source) {
  const { ok, problems, loop } = validateLoop(parseJson("loop.json", source));
  if (!ok) throw new FxLoopError("loop.json", problems);
  return loop;
}

/* -------------------------------------------------------------- манифест -- */

/** Проверка `manifest.json` набора. Возвращает `{ ok, problems, manifest }`. */
export function validateManifest(raw) {
  const problems = [];
  const add = (path, message) => problems.push({ path, message });
  if (!isObject(raw)) return { ok: false, problems: [{ path: "$", message: "нужен объект" }], manifest: null };
  if (raw.schema !== SCHEMA) add("schema", `должно быть ${SCHEMA}`);
  if (raw.version !== FORMAT_VERSION) add("version", `должно быть ${FORMAT_VERSION}`);
  if (!Array.isArray(raw.loops)) add("loops", "нужен список петель");
  else {
    const seen = new Set();
    raw.loops.forEach((entry, index) => {
      const path = `loops[${index}]`;
      if (!isObject(entry)) return add(path, "объект");
      if (typeof entry.id !== "string" || !LOOP_ID.test(entry.id)) add(`${path}.id`, "латиница, цифры, _ и -");
      if (!MODES.includes(entry.mode)) add(`${path}.mode`, `один из ${MODES.join(", ")}`);
      if (!loopWeaponClassOk(entry.mode, entry.weaponClass)) add(`${path}.weaponClass`, `один из ${WEAPON_CLASSES.join(", ")}${entry.mode === "walk" ? ", none" : ""}`);
      if (typeof entry.weapon !== "string" || !entry.weapon) add(`${path}.weapon`, "имя модели игры");
      const key = `${entry.mode}/${entry.id}`;
      if (seen.has(key)) add(`${path}.id`, `петля ${key} повторена`);
      seen.add(key);
      if (MODES.includes(entry.mode) && entry.path !== loopPath(entry)) add(`${path}.path`, `должно быть ${loopPath(entry)}`);
      if (entry.mode === "hit" && !HIT_BONES.includes(entry.bone)) add(`${path}.bone`, HIT_BONES.join(" | "));
      if (entry.view !== undefined && !VIEWS.includes(entry.view)) add(`${path}.view`, VIEWS.join(" | "));
      else if (MODES.includes(entry.mode)) {
        const allowed = MODE_VIEWS[entry.mode];
        if (entry.view !== undefined && !allowed.includes(entry.view)) add(`${path}.view`, `для режима ${entry.mode}: ${allowed.join(" | ")}`);
        if (VIEW_REQUIRED.includes(entry.mode) && !allowed.includes(entry.view)) add(`${path}.view`, allowed.join(" | "));
      }
      if (entry.distance !== undefined && !DISTANCES.includes(entry.distance)) add(`${path}.distance`, DISTANCES.join(" | "));
      else if (entry.distance !== undefined && entry.mode !== "hit") add(`${path}.distance`, "расстояние — только у записей hit");
      else if (entry.mode === "hit" && DISTANCE_VIEWS.includes(entry.view) && entry.distance === undefined) add(`${path}.distance`, DISTANCES.join(" | "));
      if (!Number.isInteger(entry.frameCount) || entry.frameCount < 2 || entry.frameCount > FRAME_COUNT_MAX) add(`${path}.frameCount`, `целое от 2 до ${FRAME_COUNT_MAX}`);
      if (!finite(entry.durationMs) || !(entry.durationMs > 0)) add(`${path}.durationMs`, "положительное число");
      if (!isObject(entry.files)) return add(`${path}.files`, "нужен объект файлов { имя: { sha256, bytes } }");
      for (const [name, file] of Object.entries(entry.files)) {
        const here = `${path}.files["${name}"]`;
        if (!isLoopFileName(name)) add(here, "неизвестный файл петли");
        else if (!isObject(file) || typeof file.sha256 !== "string" || !SHA256.test(file.sha256) || !Number.isInteger(file.bytes) || file.bytes <= 0) add(here, "{ sha256: 64 знака hex строчными, bytes: целое больше нуля }");
      }
      if (Number.isInteger(entry.frameCount) && entry.frameCount >= 2 && entry.frameCount <= FRAME_COUNT_MAX) {
        const missing = requiredLoopFiles().filter((name) => entry.files[name] === undefined);
        if (missing.length) add(`${path}.files`, `нет файлов: ${missing.join(", ")}`);
      }
    });
  }
  return problems.length ? { ok: false, problems, manifest: null } : { ok: true, problems: [], manifest: raw };
}

/** Разбор манифеста (текст или объект). Бросает `FxLoopError`. */
export function parseManifest(source) {
  const { ok, problems, manifest } = validateManifest(parseJson("manifest.json", source));
  if (!ok) throw new FxLoopError("manifest.json", problems);
  return manifest;
}

/**
 * Петли набора под выбор: `{ mode, bone?, view?, distance? }` → записи манифеста. Сначала запасная группа оружия (`rifle`), дальше — порядок манифеста:
 * кто берёт «первую петлю режима», не зная об оружии, получает винтовку.
 */
export function pickLoops(manifest, { mode, weaponClass, bone, view, distance } = {}) {
  const found = manifest.loops.filter(
    (entry) =>
      entry.mode === mode &&
      (!weaponClass || entry.weaponClass === weaponClass) &&
      (!bone || entry.bone === bone) &&
      (!view || viewOf(entry) === view) &&
      (!distance || entry.distance === distance),
  );
  const spare = (entry) => (loopWeaponGroup(entry) === DEFAULT_LOOP_WEAPON_GROUP ? 0 : 1);
  return found.sort((a, b) => spare(a) - spare(b));
}

/** Что в наборе можно переключить: ракурсы и расстояния записей `entries` (результат `pickLoops` без `view` и `distance`). */
export function loopChoices(entries, { view } = {}) {
  const views = VIEWS.filter((name) => entries.some((entry) => viewOf(entry) === name));
  const distances = DISTANCES.filter((name) => entries.some((entry) => entry.distance === name && (!view || viewOf(entry) === view)));
  return { views, distances };
}

/** Файлы петли с проверкой sha256 (как `verifySceneFiles`): список расхождений словами, пустой — набор цел. */
export async function verifyLoopFiles(entry, { bytesOf, sha256 }) {
  const problems = [];
  for (const [name, file] of Object.entries(entry.files)) {
    const bytes = await bytesOf(name);
    if (!bytes) problems.push(`${entry.id}/${name}: файла нет`);
    else if (bytes.byteLength !== file.bytes) problems.push(`${entry.id}/${name}: размер ${bytes.byteLength}, в манифесте ${file.bytes}`);
    else if ((await sha256(bytes)) !== file.sha256) problems.push(`${entry.id}/${name}: sha256 другой`);
  }
  return problems;
}
