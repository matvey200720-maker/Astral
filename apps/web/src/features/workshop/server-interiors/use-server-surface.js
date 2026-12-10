/*
 * «Интерьеры серверов»: факты о поверхности, взятой щелчком (`server-interiors-surface.js`), — в потоке: растр листа на больших сценах считается десятки
 * миллисекунд, окно не ждёт. Ответ — `null` (щелчка по листу не было), `{ state: "counting" | "failed" }` или `{ state: "ready", tiled, shared, places }`.
 */

import { useEffect, useRef, useState } from "react";
import { surfaceFacts } from "./server-interiors-surface.js";

const COUNTING = Object.freeze({ state: "counting" });
const FAILED = Object.freeze({ state: "failed" });

/* Сетки с этим листом своими массивами и место взятой среди них: виды общего буфера сцены увезли бы в поток весь буфер. */
function requestOf(asset, material, meshIndex, face) {
  const key = String(material || "").toLowerCase();
  const meshes = [];
  let at = -1;
  (asset?.meshes || []).forEach((mesh, index) => {
    if (String(asset.materials?.[mesh.material]?.name || "").toLowerCase() !== key) return;
    if (index === meshIndex) at = meshes.length;
    meshes.push({ positions: mesh.positions.slice(), uvs: mesh.uvs?.slice() || null, indices: mesh.indices?.slice() || null });
  });
  return at < 0 || !Number.isInteger(face) ? null : { meshes, surface: { at, face } };
}

/** `asset` — сцена кадра целиком (по её номерам сеток отвечает щелчок), `aimed` — `{ material, meshIndex, face }` или `null`. */
export function useServerSurface(asset, aimed) {
  const [answer, setAnswer] = useState({ key: null, found: null });
  const worker = useRef(null);
  const serial = useRef(0);
  const key = aimed && asset ? `${aimed.material}|${aimed.meshIndex}|${aimed.face}` : "";
  useEffect(() => {
    if (!key) return undefined;
    const request = requestOf(asset, aimed.material, aimed.meshIndex, aimed.face);
    if (!request) {
      setAnswer({ key, found: null });
      return undefined;
    }
    const done = (found) => setAnswer({ key, found: found ? { state: "ready", ...found } : FAILED });
    /* Без потоков (проверки) — на месте. */
    if (typeof Worker !== "function") {
      done(surfaceFacts(request.meshes, request.surface.at, request.surface.face));
      return undefined;
    }
    try {
      worker.current ||= new Worker(new URL("./server-interiors-islands-worker.js", import.meta.url), { type: "module" });
    } catch {
      done(null);
      return undefined;
    }
    serial.current += 1;
    const id = serial.current;
    worker.current.onmessage = ({ data }) => {
      if (data.id === id) done(data.found);
    };
    worker.current.onerror = () => {
      worker.current?.terminate?.();
      worker.current = null;
      done(null);
    };
    worker.current.postMessage({ id, ...request });
    return undefined;
    // Ключ описывает щелчок; сама запись `aimed` на каждый рендер своя.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, asset]);
  useEffect(() => () => worker.current?.terminate?.(), []);
  if (!key) return null;
  return answer.key === key ? answer.found : COUNTING;
}
