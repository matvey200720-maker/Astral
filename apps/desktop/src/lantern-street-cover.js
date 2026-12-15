/*
 * Обложка «Фонарей» редукса: столбы автора на ночной улице из игры (лид, 14.12.2026).
 *
 * Мастерская фонарей показывает по умолчанию кадр улицы Davis из игры, а вид «cover» — ту же улицу ночью с горящей лампой (`lamps-editor/lamp-cover-frame.js`). Печь снимала один столб автора
 * на студии мастерской (`lantern-night-cover.js`). Теперь обложка — тот же кадр улицы, но на месте штатных столбов стоят столбы автора с его огнями: печь собирает сцену одного столба (его модель,
 * его листы, листы игры тем, чего нет у автора) и свет из `LightAttributes` его файла, а окно ставит копии столба на места штатных столбов квартала (`catalog/part-covers/lantern-street-cover.js`).
 *
 * Отказ вместо подмены: нет игры, нет столба, сцена не собралась, окно не сняло кадр (нет неба или облаков игры, в квартале нет столбов, не дошёл лист модели) — ошибка с началом `STREET_SAY.prefix`
 * и причиной. Печь пишет её строкой «! lanterns · <часть>: кадр улицы не снят: …», станция ставит часть в «доработать» (`street-failed`, `station-needs-work.mjs`). На студию обложка не откатывается.
 * Трассы вдоль дорог (нарисованный вид «Фонари вдоль трасс») в печь не переносятся — решение лида.
 */

import { selectPole } from "./lantern-night-cover.js";
import { modelsScene } from "./mod-model-scene.js";

/** Слова отказа. Начало `prefix` узнаёт станция (`station-needs-work.mjs: STREET_REASON`): менять только вместе с ней. */
export const STREET_SAY = Object.freeze({
  prefix: "кадр улицы не снят: ",
  noGame: "печь запущена без игры (нужны --game и --keys)",
  noWindow: "у печи нет окна-съёмщика",
  noPole: "у части нет подходящего столба (уличный фонарь с листами в файлах)",
  noScene: "сцена столба автора не собралась",
  noFrame: "окно не вернуло кадр",
});

const encoder = new TextEncoder();
const jsonFile = (name, value) => ({ name, bytes: encoder.encode(JSON.stringify(value)) });

const refusal = (reason) => new Error(STREET_SAY.prefix + reason);

/** Ракурс сцены для окна: окну нужна рамка для сцены, сам глаз кадра улицы задаёт вид «cover» квартала (`lampCoverShot`). */
const poseOf = (fact) => ({
  yaw: -0.45,
  pitch: 0.12,
  crop: true,
  zoom: 0.8,
  bounds: { min: [...fact.min], max: [...fact.max] },
});

/** Свет модели для окна: только числа записи (`readModelLights`); положение и направление — в осях модели (Z вверх), низ модели — на нуле, как её поставила сцена. */
export const streetLightsOf = (pole) =>
  (pole.lights || []).map((light) => ({
    type: light.type,
    position: [...light.position],
    direction: [...light.direction],
    colour: [...light.colour],
    intensity: light.intensity,
    falloff: light.falloff,
    exponent: light.exponent,
    cone: [...light.cone],
  }));

/**
 * Кадр улицы со столбами автора: `{ png, eyeNote, lights, pole }` или ошибка с причиной (`STREET_SAY`).
 * `job`: `files` (модели и словари части), `name`, `render` (окно-съёмщик), `fill` (листы игры тем, чего нет у автора), `gameRoot` (папка игры).
 * `deps` — подмены для теста: `select` (выбор столба), `scene` (сборка сцены).
 */
export async function lanternStreetCover(job, deps = {}) {
  const { files = [], name = "", render, fill = null, gameRoot = "" } = job;
  const { select = selectPole, scene = modelsScene } = deps;
  if (!gameRoot) throw refusal(STREET_SAY.noGame);
  if (typeof render !== "function") throw refusal(STREET_SAY.noWindow);
  const { pole } = await select(files);
  if (!pole) throw refusal(STREET_SAY.noPole);
  /* Низ и середина модели — как у неё в файле (`at` ноль, `ground` ноль): место столба на улице задаёт экземпляр штатного столба, а не сцена. */
  const built = await scene({ files, plan: { items: [{ name: pole.fact.name, at: [0, 0], ground: 0 }] }, fill, emissive: true });
  if (!built) throw refusal(STREET_SAY.noScene);
  const head = { scene: "mod", frame: "models", view: poseOf(pole.fact), street: { lights: streetLightsOf(pole) } };
  const request = [jsonFile("scene.json", head), { name: "scene.bin", bytes: built.bytes }, ...built.sheets.map(({ key, bytes }) => ({ name: key, bytes }))];
  const shot = await Promise.resolve(render({ kind: "redux-part", partKind: "scene", name, files: request, sea: { gameRoot } })).catch((failure) => {
    throw refusal(String(failure?.message || failure));
  });
  if (!shot?.png?.length) throw refusal(shot?.fxReason || STREET_SAY.noFrame);
  return { png: shot.png, eyeNote: shot.eyeNote || "", lights: head.street.lights.length, pole: pole.fact.name };
}
