/*
 * Виды обложек, у которых штатную картинку перекрашивают по работе (`tint-recipes.js`, 10.12.2026). Список лёгкий нарочно: окно спрашивает
 * только «есть ли рецепт», а сами рецепты с разборщиками работ живут в потоках подкраски (`tint-worker*.js`).
 */
export const TINT_KINDS = Object.freeze(
  new Set([
    "water",
    "roads",
    "vegetation",
    "busstops",
    "sky",
    "lamps",
    "arenas",
    "billboards",
  ]),
);

/*
 * Какой поток подкраски несёт разборщик вида (`tint-cover.js` запускает их по одному): у каждого — только свои разборщики, чтобы поток воды
 * не грузил опись билбордов. Сторож — `test/tint-cover.test.js`.
 */
export const TINT_WORKERS = Object.freeze({
  water: "streets",
  roads: "streets",
  vegetation: "streets",
  busstops: "streets",
  lamps: "streets",
  sky: "sky",
  arenas: "arenas",
  billboards: "billboards",
});

/* Версия подкраски: поменялись маски или рецепты — прежние картинки из памяти окна не находятся. */
export const TINT_VERSION = 2;

export const tintableKind = (kind) => TINT_KINDS.has(String(kind || ""));
