/*
 * Обложка «Фонарей» редукса: столбы автора на ночной улице из игры (лид, 14.12.2026).
 *
 * Тот же кадр, что вид «cover» мастерской фонарей (`lamps-editor/lamp-cover-frame.js`): квартал Davis из установленной GTA V, глаз, рамка, объём улицы, час и ночь — всё берётся оттуда
 * (`lampCoverShot`), кадр снимает тот же `captureBlockFrame`. Отличие одно, и оно в смысле обложки: в мастерской на улице стоят штатные столбы с огнями работы, а в печи — столбы автора
 * редукса. Штатные столбы квартала прячутся (`scene.setPieceHidden`), на их места (матрицы экземпляров, `pieceMatrices`) ставятся копии модели автора — той же, что собрала печь на студии, со
 * своими листами и своим обликом материалов, а лампы — по записи света (`LightAttributes`) из его же файла: цвет, сила, дальность, спад и конус — те числа, что игра возьмёт у модели.
 *
 * Нет игры, неба, столбов в квартале, листа у модели или кадра — `{ reason }`: ничего не подменяется нарисованным столбом и студией, печь пишет причину в журнал и ставит часть в «доработать».
 * Трассы вдоль дорог (нарисованный вид «Фонари вдоль трасс») сюда не входят: решение лида, 14.12.2026. Мачта светофора вида «cover» тоже не ставится — это не столб автора.
 */
import * as THREE from "three";
import { STREET_BONES, lampGroupOf } from "@modovik/street-light-contract/lamps";
import { captureBlockFrame, eyeLine } from "../../workshop/timecycle-block/block-capture.js";
import { blockLighting } from "../../workshop/timecycle-block/block-light.js";
import { lampCoverShot, waitForHeads } from "../../workshop/lamps-editor/lamp-cover-frame.js";
import { lampHeads, lampSlots } from "../../workshop/lamps-editor/lamp-street.js";
import { gameToSceneMatrix } from "./marks-compositor.js";
import { EMISSIVE_GLOW } from "../../../components/desktop/workshop/mega-mall-scene.js";

/** Детали квартала, на чьи места встают столбы автора: уличные столбы игры `prop_streetlight_*` (группа «Улицы» контракта ламп; настенные и старые фонари — не столбы), которых в квартале есть экземпляры. */
export const STREET_PIECES = Object.freeze(Object.keys(STREET_BONES).filter((model) => model.startsWith("prop_streetlight") && lampGroupOf(model) === "street"));

/** Сколько ждать, пока бандл пропов положит меши столбов в сцену, мс: до этого прятать нечего, а модель автора встанет рядом со штатной. */
const PARTS_WAIT_MS = 30_000;
const PARTS_POLL_MS = 250;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Лампы автора как «записи света улицы»: по одной на каждую лампу модели и каждую деталь квартала, `local` — точка и направление в осях модели (Z вверх; запись уже в осях модели:
 * кость лампы учтена, когда читали файл, `model-lights.js`). Формат — как у `streetLights` мастерской, дальше его берёт `lampHeads`.
 * @param {object[]} lights — свет модели автора (`readModelLights`: `position`, `direction`, `colour` 0…255, `intensity`, `falloff`, `exponent`, `cone`)
 * @param {string[]} [pieces]
 */
export function authorStreetLights(lights, pieces = STREET_PIECES) {
  const out = [];
  for (const model of pieces)
    for (const light of lights || []) {
      if (!(Number(light?.intensity) > 0)) continue;
      out.push({ model, light, local: { position: [...light.position], direction: [...light.direction] } });
    }
  return out;
}

/** Числа лампы автора для прожектора кадра: цвет 0…1, сила, дальность, спад, внешний угол конуса (градусы) — как в `lampValues` мастерской, но из записи самого файла, без правки работы. */
export function authorLampValues(light) {
  const colour = Array.isArray(light.colour) ? light.colour : [255, 255, 255];
  return {
    colour: colour.slice(0, 3).map((value) => (Number(value) || 0) / 255),
    intensity: Math.max(0, Number(light.intensity) || 0),
    falloff: Math.max(0, Number(light.falloff) || 0),
    exponent: Math.max(0, Number(light.exponent) || 0),
    cone: Array.isArray(light.cone) ? Number(light.cone[1]) || 0 : 0,
  };
}

/** Где ставить столбы: `[{ key, matrix }]` — все экземпляры деталей `pieces` в квартале (`scene.pieceMatrices`). */
export const streetPlaces = (scene, pieces = STREET_PIECES) =>
  pieces.flatMap((key) => (scene.pieceMatrices(key) || []).map((matrix) => ({ key, matrix })));

/**
 * Облик материалов столба автора в кадре улицы: цвет листа и свечение. Материал, чей шейдер светится (`emissive*`, у колпака — `emissivenight_geomnightonly`; печь отметила его в сцене,
 * `mod-place-scene.js: materialEmission`), светится с той же силой, что светящиеся детали штатного квартала ночью (`EMISSIVE_GLOW`, `mega-mall-scene.js`), цветом своего листа: сила идёт не
 * из множителя файла (16 у колпака дал бы 2,3 — вдвое ярче штатных), а из той же шкалы, что у штатного столба рядом. Час кадра — ночь (21), ночной множитель штатных там 1.
 */
export const streetLook = (_index, info) => ({ colour: info.colour, emission: info.emissive ? EMISSIVE_GLOW : 0 });

/** Светящиеся материалы в дереве столба: `{ count, strengths }` — сколько материалов и с какой силой (`uRcEmission`) легли в кадр. Строка идёт в журнал печи (`streetNote`). */
export function glowOf(root) {
  const strengths = new Set();
  const seen = new Set();
  root.traverse((object) => {
    for (const material of [object.material].flat()) {
      if (!material || seen.has(material)) continue;
      seen.add(material);
      const value = material.userData?.recolour?.uRcEmission?.value;
      if (value > 0) strengths.add(Math.round(value * 100) / 100);
    }
  });
  return { count: [...seen].filter((material) => material.userData?.recolour?.uRcEmission?.value > 0).length, strengths: [...strengths] };
}

/** Строка журнала печи по кадру: откуда небо, свечение материалов столба и что решил глаз игры. */
export const streetNote = (frame) =>
  `небо ${frame?.fromGame ? "из игры" : "не из игры"}; светящихся материалов столба в кадре ${frame?.glow?.count ?? "?"}${frame?.glow?.strengths?.length ? ` (сила ${frame.glow.strengths.join(", ")})` : ""}; ${eyeLine(frame?.eye)}`;

/** Матрица копии столба: оси игры (Z вверх) модели автора → оси сцены, потом место экземпляра. */
export function poleMatrix(instance) {
  const toScene = new THREE.Matrix4().fromArray(gameToSceneMatrix([0, 0, 0]));
  return new THREE.Matrix4().multiplyMatrices(instance, toScene);
}

/** Ждать, пока бандл с мешами штатных столбов встанет: пока он едет, `pieceParts` пуст, а прятать нечего. Ответ — есть ли хоть одна деталь с мешами. */
async function untilPartsLanded(scene, keys) {
  for (let waited = 0; waited < PARTS_WAIT_MS; waited += PARTS_POLL_MS) {
    if (keys.some((key) => scene.pieceParts(key).length)) return true;
    await pause(PARTS_POLL_MS);
  }
  return false;
}

/**
 * Кадр улицы со столбами автора — `{ url, fromGame, eye }` или `{ reason }`.
 * @param {object} input
 * @param {string} input.gameRoot — папка игры
 * @param {{ borrowContent: () => { content: object, give: () => void } }} input.stage — кадр снимков с собранной сценой одного столба (его оси — игры, низ — на нуле, листы на месте)
 * @param {object[]} input.lights — свет модели автора (`readModelLights`)
 * @param {{ width: number, height: number }} input.size
 */
export async function lanternStreetFrame({ gameRoot, stage, lights, size }) {
  if (!gameRoot) return { reason: "печь запущена без игры" };
  if (!stage?.borrowContent) return { reason: "сцена столба автора не собралась" };
  const entries = authorStreetLights(lights);
  const lent = stage.borrowContent();
  const holders = [];
  let absent = "";
  try {
    const result = await captureBlockFrame({
      gameRoot,
      size,
      strictSources: true,
      ...lampCoverShot(),
      /* Светофорной мачты вида «cover» в печи нет: на улице только столбы автора. */
      extraPlacements: [],
      prepare: async (scene) => {
        const places = await waitForHeads(() => streetPlaces(scene));
        if (!places.length) {
          absent = "в квартале из игры не нашлось штатных столбов, на чьи места встают столбы автора";
          return;
        }
        const keys = [...new Set(places.map((place) => place.key))];
        if (!(await untilPartsLanded(scene, keys))) {
          absent = "бандл пропов квартала не приехал: штатные столбы не спрятать";
          return;
        }
        for (const key of keys) scene.setPieceHidden(key, true);
        const root = scene.compositor.view.scene;
        for (const place of places) {
          const holder = new THREE.Group();
          holder.matrixAutoUpdate = false;
          holder.matrix.copy(poleMatrix(place.matrix));
          const pole = lent.content.clone(true);
          pole.traverse((object) => {
            if (!object.isMesh) return;
            object.castShadow = true;
            object.receiveShadow = true;
          });
          holder.add(pole);
          root.add(holder);
          holders.push(holder);
        }
        /* Лампы — по записи света автора на местах столбов; ночь — из света таймцикла, как у мастерской. */
        const heads = lampHeads(entries, (model) => scene.pieceMatrices(model));
        if (entries.length)
          scene.setLampSource((camera, state) => lampSlots({ heads, style: authorLampValues, eye: camera.position, night: blockLighting(state).night }));
        /* Новые сетки — в программы кадра (тень каскадами, туман, облик), до первого снимка. */
        await scene.compositor.view.warm();
      },
    });
    if (absent) return { reason: absent };
    return result?.url ? { ...result, glow: glowOf(lent.content) } : result;
  } finally {
    for (const holder of holders) holder.removeFromParent();
    lent.give();
  }
}
