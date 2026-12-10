/*
 * «Интерьеры серверов»: кадр листа под «убрать лист» и отделку арены — так же, как поставит установка: отделка по развёртке листа
 * (`finishRepeats`, светотень листа долей `shade`), «убран» — материала в кадре нет. Картинку, цвет и заливку рисует общий облик листа кадра.
 */

import { finishRepeats } from "@modovik/climb-contract/recolor/finish";
import { sheetShows } from "./server-interiors-sheet-edits.js";

const MIN_REFERENCE = 0.05;

/* Яркость среднего цвета листа 0…1: от неё считается светотень под отделкой. */
const luma = (hex) => {
  const value = parseInt(String(hex || "#808080").slice(1), 16);
  return (
    (0.2126 * ((value >> 16) & 255) +
      0.7152 * ((value >> 8) & 255) +
      0.0722 * (value & 255)) /
    255
  );
};

/**
 * `sheet` — правка листа работы, `info` — запись материала сцены, `base` — облик, что дал кадр, `texture` — готовая текстура отделки этого
 * листа или `null` (пока её нет, лист остаётся как был).
 */
export function sheetFrameOverride(sheet, info, base, texture) {
  const shows = sheetShows(sheet);
  if (shows?.kind === "hidden") return { colour: info.colour, visible: false };
  if (shows?.kind !== "finish" || !texture) return base;
  const repeats = finishRepeats(shows.finish);
  const plate = info.texture == null;
  /* Блеск листа ложится поверх отделки: поля независимы. */
  const gloss = base?.roughness == null ? null : { roughness: base.roughness };
  return {
    ...gloss,
    colour: info.colour,
    finish: {
      texture,
      mode: "uv",
      uv: [repeats, repeats, 0, 0],
      shade: shows.finish.shade / 100,
      ref: plate ? 0.5 : Math.max(MIN_REFERENCE, luma(info.colour)),
    },
  };
}
