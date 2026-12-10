import { useEffect, useState } from "react";
import { reachOfGlbHead } from "@modovik/clothing/glb-reach";

/*
 * Размах рукава вещи каталога по её готовой модели (09.12.2026, «верхи в игре: пропадают руки»). У карточки мода есть GLB витрины (`mod.model`), а границы вершин лежат в самом его начале —
 * хватает первых килобайт (`Range`), тело модели не качается. Окно «Установить» сравнивает размах с тем, до куда игра прячет руку торсом под вещью-целью (`torso-fit.js`).
 * Не прочлось (нет модели, сеть, не GLB) — размаха нет, и окно проверяет вещь по названию, как раньше.
 */
const HEAD_BYTES = 32768;
const heads = new Map();

async function readHead(url) {
  const response = await fetch(url, {
    headers: { Range: `bytes=0-${HEAD_BYTES - 1}` },
  });
  if (!response.ok) return null;
  /* Сервер, не знающий `Range`, отдаёт всю модель: берём первые килобайты и закрываем поток. */
  const reader = response.body?.getReader?.();
  if (!reader)
    return new Uint8Array(await response.arrayBuffer()).subarray(0, HEAD_BYTES);
  const chunks = [];
  let have = 0;
  while (have < HEAD_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    have += value.length;
  }
  reader.cancel().catch(() => {});
  const head = new Uint8Array(Math.min(have, HEAD_BYTES));
  let at = 0;
  for (const chunk of chunks) {
    if (at >= head.length) break;
    head.set(chunk.subarray(0, head.length - at), at);
    at += chunk.length;
  }
  return head;
}

/** Размах рукава (м) по GLB вещи; `null` — модели нет или границ в ней не прочесть. Ответ помнится на сессию, сбой — нет (следующее открытие пробует снова). */
export function modelReachOf(url) {
  const address = String(url || "");
  if (!address) return Promise.resolve(null);
  if (!heads.has(address)) {
    const pending = readHead(address)
      .then((head) => (head ? reachOfGlbHead(head) : null))
      .catch(() => {
        heads.delete(address);
        return null;
      });
    heads.set(address, pending);
  }
  return heads.get(address);
}

/** Забыть прочитанное (тесты). */
export function forgetModelReaches() {
  heads.clear();
}

/** Размах рукава по адресу модели и «дочитано ли»: `ready` — ответ получен (или адреса нет), `reach` — `null`, если не прочлось. */
export function useModelReachState(url) {
  const [state, setState] = useState({ url: "", reach: null });
  useEffect(() => {
    if (!url) return undefined;
    let alive = true;
    modelReachOf(url).then((reach) => alive && setState({ url, reach }));
    return () => {
      alive = false;
    };
  }, [url]);
  if (!url) return { reach: null, ready: true };
  return state.url === url
    ? { reach: state.reach, ready: true }
    : { reach: null, ready: false };
}

/** Размах рукава вещи по адресу её модели: `null`, пока читается и если не прочлось. */
export const useModelReach = (url) => useModelReachState(url).reach;
