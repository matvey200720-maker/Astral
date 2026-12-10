/*
 * «Интерьеры серверов»: листы кадра, что красятся в потоке, — эффект цвета, своя картинка по местам и цвет по поверхностям. У каждой своей текстуры листа картинка своя и
 * красится из своего растра (так же, как установка красит каждый файл листа). Протяжка органа даёт новые задания чаще, чем поток успевает: у
 * текстуры красится одно разом, а следующее — самое свежее из пришедших; пока новое не готово, на листе стоит прежнее.
 */

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { getWorkshopAsset } from "../../../components/desktop/workshop/workshop-assets.js";
import { createSheetPainter } from "./server-interiors-sheet-paint-client.js";

export const sheetPaintKey = (entry) => `${entry.game}|${entry.texture}`;

const signatureOf = (job) =>
  job.kind === "places"
    ? JSON.stringify([job.kind, job.picture, job.fit, job.islands])
    : job.kind === "surface"
      ? JSON.stringify([job.kind, job.colour, job.flat, job.islands])
      : JSON.stringify([
        job.kind,
        job.effect.mode,
        job.effect.colour,
        job.effect.colour2,
        job.effect.direction,
        job.effect.shift,
      ]);

/* Своя картинка из хранилища окна как есть, без домножения на прозрачность: установка берёт её пиксели. */
async function pictureBitmap(asset) {
  const blob = await getWorkshopAsset(asset);
  if (!blob || typeof createImageBitmap !== "function") return null;
  return createImageBitmap(blob, {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
}

function textureOf(image) {
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.NoColorSpace;
  texture.flipY = false;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const release = (texture) => {
  texture.dispose();
  texture.image?.close?.();
};

/** `wanted` — `Map` ключ текстуры → `{ entry, job }`, `source(entry)` — картинка листа игры. Ответ: `Map` ключ → готовая текстура. */
export function useServerSheetPaints(wanted, source) {
  const [textures, setTextures] = useState(() => new Map());
  const state = useRef(null);
  if (!state.current)
    state.current = { painter: null, lanes: new Map(), wanted, source };
  state.current.wanted = wanted;
  state.current.source = source;

  useEffect(() => {
    const box = state.current;
    const run = async (key, lane) => {
      lane.busy = true;
      while (lane.next && !box.closed) {
        const { entry, job } = lane.next;
        lane.next = null;
        box.painter ||= createSheetPainter();
        const image = await box.painter
          .paint(
            key,
            () => box.source(entry),
            job,
            () => pictureBitmap(job.picture),
          )
          .catch(() => null);
        if (!image) continue;
        /* Пока считали, лист сняли или кадр закрыли — картинка не нужна. */
        if (box.closed || !box.wanted.has(key)) {
          image.close?.();
          continue;
        }
        setTextures((now) => new Map(now).set(key, textureOf(image)));
      }
      lane.busy = false;
    };
    box.closed = false;
    for (const [key, task] of wanted) {
      const lane = box.lanes.get(key) || {
        busy: false,
        next: null,
        signature: "",
      };
      box.lanes.set(key, lane);
      const signature = signatureOf(task.job);
      if (lane.signature === signature) continue;
      lane.signature = signature;
      lane.next = task;
      if (!lane.busy) run(key, lane);
    }
    const gone = [...box.lanes.keys()].filter((key) => !wanted.has(key));
    for (const key of gone) box.lanes.delete(key);
    if (gone.length)
      setTextures((now) => {
        if (!gone.some((key) => now.has(key))) return now;
        const next = new Map(now);
        for (const key of gone) next.delete(key);
        return next;
      });
  }, [wanted]);

  /* Прежние текстуры отпускаются после того, как кадр получил новые. */
  const shown = useRef(textures);
  useEffect(() => {
    const kept = new Set(textures.values());
    for (const texture of shown.current.values())
      if (!kept.has(texture)) release(texture);
    shown.current = textures;
  }, [textures]);

  useEffect(() => {
    const box = state.current;
    return () => {
      box.closed = true;
      box.lanes.clear();
      box.painter?.close();
      box.painter = null;
      for (const texture of shown.current.values()) release(texture);
      shown.current = new Map();
    };
  }, []);

  return textures;
}
