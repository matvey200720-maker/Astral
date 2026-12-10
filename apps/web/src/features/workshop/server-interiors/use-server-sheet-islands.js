/*
 * «Интерьеры серверов»: места взятого листа в помещении кадра. Считаются в потоке один раз на лист и держатся, пока открыта сцена помещения.
 */

import { useEffect, useRef, useState } from "react";
import { editableSheet } from "../majestic-interiors-editor/majestic-sheets-data.js";
import { islandsOfMeshes } from "./server-interiors-islands.js";

const OFF = Object.freeze({ state: "off", islands: [], tiled: false });
const COUNTING = Object.freeze({
  state: "counting",
  islands: [],
  tiled: false,
});
const FAILED = Object.freeze({ state: "failed", islands: [], tiled: false });

/* Сцена → лист → обещание его мест. */
const known = new WeakMap();

/* Сетки листа своими массивами: виды общего буфера сцены увезли бы в поток весь буфер. */
const meshesOf = (asset, name) =>
  (asset.meshes || [])
    .filter(
      (mesh) =>
        editableSheet(asset.materials?.[mesh.material], { decals: true }) ===
        name,
    )
    .map((mesh) => ({
      positions: mesh.positions.slice(),
      normals: mesh.normals?.slice() || null,
      uvs: mesh.uvs?.slice() || null,
      indices: mesh.indices?.slice() || null,
    }));

function createCounter() {
  let worker = null;
  let serial = 0;
  const waiting = new Map();
  const drop = () => {
    worker?.terminate?.();
    worker = null;
    for (const resolve of waiting.values()) resolve(null);
    waiting.clear();
  };
  return {
    count(meshes) {
      /* Без потоков (проверки) разбор идёт на месте. */
      if (typeof Worker !== "function")
        return Promise.resolve(islandsOfMeshes(meshes));
      if (!worker) {
        try {
          worker = new Worker(
            new URL("./server-interiors-islands-worker.js", import.meta.url),
            { type: "module" },
          );
        } catch {
          return Promise.resolve(null);
        }
        worker.onmessage = ({ data }) => {
          waiting.get(data.id)?.(data.found || null);
          waiting.delete(data.id);
        };
        worker.onerror = drop;
      }
      return new Promise((resolve) => {
        serial += 1;
        waiting.set(serial, resolve);
        worker.postMessage({ id: serial, meshes });
      });
    },
    close: drop,
  };
}

/** `asset` — сцена кадра, `name` — взятый лист (пусто — не считать). Ответ — `{ state: "off" | "counting" | "ready" | "failed", islands, tiled }`. */
export function useServerSheetIslands(asset, name) {
  const [answer, setAnswer] = useState({ asset: null, name: "", found: null });
  const counter = useRef(null);
  useEffect(() => {
    if (!asset || !name) return undefined;
    let alive = true;
    const shelf = known.get(asset) || new Map();
    known.set(asset, shelf);
    const ask = () => {
      if (!shelf.has(name)) {
        counter.current ||= createCounter();
        shelf.set(name, counter.current.count(meshesOf(asset, name)));
      }
      const asked = shelf.get(name);
      return asked.then((found) => {
        /* Поток упал или кадр ушёл раньше ответа: это не ответ, в запас не ложится. */
        if (!found && shelf.get(name) === asked) shelf.delete(name);
        return found;
      });
    };
    /* Одна новая попытка: поток, упавший или закрытый вместе с прежним кадром, заменяется свежим. */
    ask()
      .then((found) => found || (alive ? ask() : null))
      .then((found) => {
        if (alive)
          setAnswer({
            asset,
            name,
            found: found ? { state: "ready", ...found } : FAILED,
          });
      });
    return () => {
      alive = false;
    };
  }, [asset, name]);
  useEffect(() => () => counter.current?.close(), []);
  if (!asset || !name) return OFF;
  if (answer.asset !== asset || answer.name !== name) return COUNTING;
  return answer.found;
}
