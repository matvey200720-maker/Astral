/*
 * Расчёт гирлянды дерева для кадра: тяжёлое — разбор ствола и кроны (`findTrunks`,
 * `findCrown`) и сетки огоньков — уходит из главного потока окна (правило
 * `docs/3D.md`: разбор и пиксельные циклы — в потоке). Тот же код считает и в
 * самом окне, когда потока нет (проверки), поэтому кадр и игра строят одно и то же.
 *
 * Сообщения потоку (`garland-worker.js`):
 *   { id, type: "load", bark, leaves, hard }  — плоские массивы треугольников коры, листвы и всего твёрдого
 *   { id, type: "build", look, group, seed, lod } — сетки `{ body, glow, place }`
 * Ответ: `{ id, ok: true, result }` или `{ id, ok: false, error }`.
 */

import { treeGarlandMeshes } from "@modovik/tree-fx/garlands.js";
import { treeAxes, unpackTriangles } from "@modovik/tree-fx/tree-geometry.js";

/** Задание на одно дерево: `load` держит стволы и крону, `build` строит по ним сетки. */
export function createGarlandJob() {
  let axes = { trunks: [], crown: null };
  return {
    load({ bark, leaves, hard }) {
      axes = treeAxes({
        bark: unpackTriangles(bark),
        leaves: unpackTriangles(leaves),
        hard: hard ? unpackTriangles(hard) : [],
      });
      return { trunks: axes.trunks.length, crown: Boolean(axes.crown) };
    },
    build({ look, group = "", seed = 1, lod = "high" }) {
      return treeGarlandMeshes(look, axes.trunks, lod, {
        crown: axes.crown,
        group,
        seed,
      });
    },
  };
}

/** Массивы, которые уходят из потока без копирования. */
export function transferables(result) {
  const list = [];
  for (const mesh of [result?.body, result?.glow])
    if (mesh)
      for (const array of [
        mesh.positions,
        mesh.normals,
        mesh.uvs,
        mesh.indices,
        mesh.cells,
      ])
        list.push(array.buffer);
  return list;
}

/** Ответ потока на сообщение: общий для потока и проверок. */
export function answer(job, message) {
  try {
    if (message.type === "load")
      return { id: message.id, ok: true, result: job.load(message) };
    if (message.type === "build")
      return { id: message.id, ok: true, result: job.build(message) };
    return { id: message.id, ok: false, error: "неизвестное сообщение" };
  } catch (error) {
    return {
      id: message.id,
      ok: false,
      error: String(error?.message || error).slice(0, 200),
    };
  }
}
