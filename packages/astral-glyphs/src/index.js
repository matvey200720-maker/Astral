// Единый вход набора знаков: только повторные экспорты, ни кода, ни значений по умолчанию.
// Пакет помечен `sideEffects: false`, и сборщик выбрасывает каждый знак, который продукт не нарисовал,
// поэтому здесь нельзя ничего вычислять и ничего подключать ради побочных действий.
// Каждый файл знаков отдаётся целиком: в нём нет ничего, кроме знаков, и нет значения по умолчанию.
// Из phosphor.jsx здесь ничего не берётся.

export { Glyph } from "./Glyph.jsx";

export * from "./actions.jsx";
export * from "./brands.jsx";
export * from "./catalog.jsx";
export * from "./devices.jsx";
export * from "./editor.jsx";
export * from "./files.jsx";
export * from "./interface.jsx";
export * from "./media.jsx";
export * from "./status.jsx";
export * from "./symbols.jsx";
export * from "./wardrobe.jsx";
export * from "./world.jsx";
