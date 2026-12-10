/*
 * «Интерьеры серверов»: что кадр рисует на листе сверх обычного облика — «убрать лист», отделка арены, эффект цвета, картинка по местам и с подгонкой «Вписать» /
 * «Заполнить». Только поля, что установка ставит (признаки `caps`): остальное в кадре не показывается, как не покажется и в игре.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { getWorkshopAsset } from "../../../components/desktop/workshop/workshop-assets.js";
import {
  finishTextureNow,
  useFinishTexture,
} from "../finish/finish-textures.js";
import { sheetShows } from "./server-interiors-sheet-edits.js";
import { sheetFrameOverride } from "./server-interiors-sheet-frame.js";
import { composeSheetPicture } from "./server-interiors-sheet-picture.js";
import {
  sheetPaintKey,
  useServerSheetPaints,
} from "./use-server-sheet-paints.js";

/** Правка листа без полей, которые у этого проекта не ставятся. */
export function installedSheetEdit(edit, caps) {
  const next = { ...edit };
  if (!caps?.hideSheet) delete next.hidden;
  if (!caps?.finish) delete next.finish;
  if (!caps?.effects) delete next.effect;
  if (!caps?.fit) delete next.fit;
  if (!caps?.islands) delete next.islands;
  if (!caps?.fill) delete next.fill;
  return next;
}

/* Что красится в потоке: эффект цвета, картинка по местам и цвет по поверхностям. */
const paintJobOf = (shows) => {
  if (shows.kind === "effect") return { kind: "effect", effect: shows.effect };
  if (shows.kind === "picture" && shows.islands)
    return {
      kind: "places",
      picture: shows.picture,
      fit: shows.fit,
      islands: shows.islands,
    };
  if ((shows.kind === "tint" || shows.kind === "fill") && shows.islands)
    return {
      kind: "surface",
      colour: shows.colour,
      flat: shows.kind === "fill",
      islands: shows.islands,
    };
  return null;
};

const composedKey = (name, shows) => `${name}|${shows.picture}|${shows.fit}`;

function canvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.flipY = false;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

async function composeTexture({ entry, source, asset, fit, colour }) {
  const blob = await getWorkshopAsset(asset);
  if (!blob || typeof createImageBitmap !== "function") return null;
  const picture = await createImageBitmap(blob);
  try {
    const base = entry && source ? await source(entry) : null;
    const canvas = composeSheetPicture({ base, picture, fit, colour });
    return canvas ? canvasTexture(canvas) : null;
  } finally {
    picture.close?.();
  }
}

/* Своя картинка в отделке читается из хранилища: по зонду на лист (хуки по числу листов не позовёшь). */
function FinishImageProbe({ name, settings, onTexture }) {
  const texture = useFinishTexture(settings);
  useEffect(() => {
    onTexture(name, texture);
    return () => onTexture(name, null);
  }, [name, texture, onTexture]);
  return null;
}

/**
 * `edits` — правки листов работы (внутри или снаружи), `materials` и `textures` — материалы и записи текстур сцены кадра, `frameSheets` — листы панели (`entry` — картинка
 * листа игры), `source(entry)` — её растр, `caps` — признаки проекта. Ответ: `override(info, base)` или `null`, когда подменять нечего, и
 * `probes` — узел, который редактор кладёт к себе.
 */
export function useServerSheetOverride({
  edits,
  materials,
  textures,
  frameSheets,
  source,
  caps,
}) {
  /* Таблица признаков приходит новым объектом на каждый вызов: пересчёт — по самим признакам. */
  const {
    fit = false,
    finish = false,
    hideSheet = false,
    effects = false,
    islands = false,
  } = caps || {};
  const shown = useMemo(() => {
    const result = new Map();
    for (const [name, edit] of Object.entries(edits || {})) {
      const kept = installedSheetEdit(edit, {
        fit,
        finish,
        hideSheet,
        effects,
        islands,
      });
      const shows = sheetShows(kept);
      if (
        shows?.kind === "hidden" ||
        shows?.kind === "finish" ||
        shows?.kind === "effect" ||
        (shows?.kind === "picture" &&
          (shows.fit !== "stretch" || shows.islands)) ||
        ((shows?.kind === "tint" || shows?.kind === "fill") && shows.islands)
      )
        result.set(name.toLowerCase(), { edit: kept, shows });
    }
    return result;
  }, [edits, fit, finish, hideSheet, effects, islands]);

  /* Узор и градиент считаются сразу, своя картинка отделки приходит зондом. */
  const [images, setImages] = useState(() => new Map());
  const onImage = useCallback((name, texture) => {
    setImages((now) => {
      if ((now.get(name) || null) === texture) return now;
      const next = new Map(now);
      if (texture) next.set(name, texture);
      else next.delete(name);
      return next;
    });
  }, []);
  const finishes = useMemo(() => {
    const result = new Map(images);
    for (const [name, { shows }] of shown)
      if (shows.kind === "finish" && shows.finish.mode !== "image")
        result.set(name, finishTextureNow(shows.finish));
    return result;
  }, [shown, images]);

  /* Склейки картинки с подгонкой: по ключу «лист, картинка, подгонка». */
  const wanted = useMemo(() => {
    const result = new Map();
    for (const material of materials || []) {
      const name = String(material?.name || "").toLowerCase();
      const found = shown.get(name);
      if (found?.shows.kind !== "picture" || found.shows.islands) continue;
      result.set(composedKey(name, found.shows), {
        entry: frameSheets.find((sheet) => sheet.name === name)?.entry || null,
        asset: found.shows.picture,
        fit: found.shows.fit,
        colour: material.colour,
      });
    }
    return result;
  }, [shown, materials, frameSheets]);

  const cache = useRef(new Map());
  const [composed, setComposed] = useState(() => new Map());
  useEffect(() => {
    let alive = true;
    let dropped = false;
    for (const [key, texture] of cache.current)
      if (!wanted.has(key)) {
        texture.dispose();
        cache.current.delete(key);
        dropped = true;
      }
    if (dropped) setComposed(new Map(cache.current));
    (async () => {
      for (const [key, task] of wanted) {
        if (cache.current.has(key)) continue;
        const texture = await composeTexture({ ...task, source }).catch(
          () => null,
        );
        if (!alive) {
          texture?.dispose();
          return;
        }
        if (!texture) continue;
        cache.current.set(key, texture);
        setComposed(new Map(cache.current));
      }
    })();
    return () => {
      alive = false;
    };
  }, [wanted, source]);
  useEffect(
    () => () => {
      for (const texture of cache.current.values()) texture.dispose();
      cache.current.clear();
    },
    [],
  );

  /* Эффект, картинка по местам и цвет поверхностей красят растр листа: у каждой текстуры, что стоит на материалах этого листа, своё задание. */
  const painting = useMemo(() => {
    const result = new Map();
    for (const material of materials || []) {
      const found = shown.get(String(material?.name || "").toLowerCase());
      const job = found && paintJobOf(found.shows);
      const entry = job && textures?.[material.texture];
      if (entry?.game) result.set(sheetPaintKey(entry), { entry, job });
    }
    return result;
  }, [shown, materials, textures]);
  const painted = useServerSheetPaints(painting, source);

  const override = useMemo(() => {
    if (!shown.size) return null;
    return (info, base) => {
      const name = String(info?.name || "").toLowerCase();
      const found = shown.get(name);
      if (!found) return base;
      if (paintJobOf(found.shows)) {
        const entry = textures?.[info.texture];
        const texture = entry?.game && painted.get(sheetPaintKey(entry));
        return texture ? { ...base, texture } : base;
      }
      if (found.shows.kind !== "picture")
        return sheetFrameOverride(found.edit, info, base, finishes.get(name));
      const texture = composed.get(composedKey(name, found.shows));
      return texture ? { ...base, texture } : base;
    };
  }, [shown, finishes, composed, painted, textures]);

  const probes = [...shown]
    .filter(
      ([, { shows }]) =>
        shows.kind === "finish" && shows.finish.mode === "image",
    )
    .map(([name, { shows }]) => (
      <FinishImageProbe
        key={name}
        name={name}
        settings={shows.finish}
        onTexture={onImage}
      />
    ));

  return { override, probes };
}
