/*
 * «Интерьеры серверов»: листы-наложения (наклейки, свет, тени) — узор и общий цвет вещи установка на них не кладёт, как на арене; свой цвет листа
 * ложится тоном (прозрачность цела). Наложение — средняя
 * прозрачность листа ниже порога арены (`arenaOverlaySheet`). У интерьеров описи листов нет, поэтому окно меряет прозрачность по картинке
 * листа (та же, что в панели): уменьшенная копия 64×64 сохраняет среднее.
 */

import { useEffect, useMemo, useState } from "react";
import { arenaOverlaySheet } from "@modovik/climb-contract/recolor/arenas";

/* Копия модели одной вещи («только эта вещь») цвет на наложение не ставит. */
export const OVERLAY_REASON =
  "Это наложение (наклейка, свет или тень) с прозрачностью: цвет и узор на него не ложатся.";
/* Лист, общий для интерьера: «Цвет» у него есть (установка кладёт его тоном), узора нет. */
export const OVERLAY_TONE_REASON =
  "Это наложение (наклейка, свет или тень) с прозрачностью: узор на него не ложится.";

const SIDE = 64;
/* Средняя прозрачность по записи текстуры: считается один раз на лист игры. */
const known = new Map();

/** Средняя прозрачность картинки 0…255; нет холста — 255 (непрозрачная). */
export async function meanAlphaOfPicture(bitmap) {
  if (!bitmap || typeof createImageBitmap !== "function") return 255;
  const small = await createImageBitmap(bitmap, {
    resizeWidth: SIDE,
    resizeHeight: SIDE,
    resizeQuality: "high",
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = SIDE;
    canvas.height = SIDE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return 255;
    context.drawImage(small, 0, 0);
    const { data } = context.getImageData(0, 0, SIDE, SIDE);
    let sum = 0;
    for (let at = 3; at < data.length; at += 4) sum += data[at];
    return sum / (SIDE * SIDE);
  } finally {
    small.close?.();
  }
}

const keyOf = (entry) => `${entry.game}|${entry.texture}`;

/** Какие из листов `names` — наложения (`useSheetOpacity`). */
export function useOverlaySheets(names, frameSheets, source) {
  return useSheetOpacity(names, frameSheets, source).overlays;
}

/* Листы меряются пачками: растры приезжают из главного процесса одним запросом, а окно перерисовывается раз на пачку, а не на лист. */
const CHUNK = 16;
/* Растр не прочитался: лист остаётся неизмеренным, но ждать его больше не нужно. */
const failed = new Set();

/* Растр у источника свой на каждый запрос: измерили — отпустили. */
const measure = (entry, source) =>
  Promise.resolve(source(entry))
    .then(async (bitmap) => {
      try {
        return await meanAlphaOfPicture(bitmap);
      } finally {
        bitmap?.close?.();
      }
    })
    .catch(() => null);

/**
 * Прозрачность листов `names`: `{ overlays, opaque, pending }` — измеренные наложения и измеренные непрозрачные, `pending` — измерены ещё не все.
 * `frameSheets` — листы кадра (`entry` — картинка листа игры), `source(entry)` — её растр. Пока лист не измерен, его нет ни там, ни там; плашки без
 * картинки — не наложения.
 */
export function useSheetOpacity(names, frameSheets, source) {
  const wanted = useMemo(() => {
    const byName = new Map(frameSheets.map((sheet) => [sheet.name, sheet]));
    return [...new Set(names)]
      .map((name) => ({ name, entry: byName.get(name)?.entry }))
      .filter((one) => one.entry);
  }, [names, frameSheets]);
  const key = wanted.map((one) => keyOf(one.entry)).join("\n");
  const [measured, setMeasured] = useState(0);

  useEffect(() => {
    if (!source) return undefined;
    let alive = true;
    (async () => {
      const left = wanted.filter(({ entry }) => !known.has(keyOf(entry)));
      for (let at = 0; at < left.length; at += CHUNK) {
        await Promise.all(
          left.slice(at, at + CHUNK).map(async ({ entry }) => {
            const alpha = await measure(entry, source);
            if (alpha !== null) known.set(keyOf(entry), alpha);
            else failed.add(keyOf(entry));
          }),
        );
        if (!alive) return;
        setMeasured((count) => count + 1);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- состав списка тот же, пока строка ключей та же
  }, [key, source]);

  return useMemo(() => {
    const overlays = new Set();
    const opaque = new Set();
    let pending = false;
    for (const { name, entry } of wanted) {
      if (!known.has(keyOf(entry))) {
        if (source && !failed.has(keyOf(entry))) pending = true;
        continue;
      }
      const alpha = known.get(keyOf(entry));
      (arenaOverlaySheet({ alpha }) ? overlays : opaque).add(name);
    }
    return { overlays, opaque, pending };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `measured` — новые измерения в общем кэше
  }, [wanted, measured]);
}
