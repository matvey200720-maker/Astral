import fs from "node:fs/promises";

/*
 * Место из моделей автора для предпросмотра мест (WP5, P3, 28.11.2026): маппинг, мегамолл, растительность со своими `.ydr` и картами `.ymap/.ytyp`. Сцену собирает ТА ЖЕ функция, что у печи
 * обложек, — `part-covers.js: buildModelPlace` (объекты в небе, закрытая оболочка, план моделей, здание из игры под полотном, сцена ARS1 и листы); печь снимает по ней кадр, здесь сцену
 * отдают окну карточки, и оно рисует тот же кадр живым. Код сборки не дублируется (дубль, что значился в замысле, не понадобился: хозяин `part-covers.js` вынес шаги).
 *
 * Работает в нити (`place-preview-thread.js`): пути файлов, а не байты, читает сама нить. Закрытая оболочка (казино внутри глухого короба) здесь не собирается — её зал строится как интерьер
 * (следующий шаг, P4): ответ `hall`, окно говорит «позже». Игры нет (`root` пусто) — вещей игры нет, как у печи без источника листов.
 *
 * Запрос: `{ files: [{ name, path }], name, hint (латиница названия части: по ней ищется модель, о которой часть), root, keysDirectory }`. Ответ: `{ scene: ArrayBuffer, sheets: [{ key, bytes: ArrayBuffer }] (все листы сцены: листы автора и те, что нить прочла у игры),
 * frame: "models" | "sky", head, bare, textured, filled, ghost, ownSheets, gameSheets }`, либо `{ hall: true }` (закрытая оболочка), либо `null` (собрать не из чего).
 */

const exactBuffer = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

/** Файлы части, из которых печь собирает модели: модели, словари, карты и описания, коллизии (их число решает «объекты в небе»). */
export const MODEL_FILES = /\.(ytd|ydr|yft|ydd|ymap|ytyp|ybn)$/i;

/**
 * `deps` — подмена для проверок: `build(job, hooks)` (по умолчанию `buildModelPlace` печи) и `enclosure(files)` (по умолчанию `enclosureOfPart`).
 */
export async function modelsPlace({ files = [], name = "", hint = "", root = "", keysDirectory = "" } = {}, deps = {}) {
  const readable = files.map(({ name: file, path }) => ({ name: String(file || ""), read: () => fs.readFile(path) }));
  const build = deps.build || (await import("./part-covers.js")).buildModelPlace;
  const enclosure = deps.enclosure || (await import("./enclosed-interior-cover.js")).enclosureOfPart;
  const sheets = root && keysDirectory ? { root, keys: keysDirectory } : null;
  const hooks = {
    show: async (place) => place,
    /* Закрытая оболочка: печь снимает её изнутри (`enclosedCover`), здесь только узнаём, что она есть. */
    enclosed: async (c) => ((await enclosure(c.files).catch(() => null)) ? { kind: "hall" } : null),
  };
  const place = await build({ files: readable, name: String(name || ""), hint: String(hint || ""), sheets }, hooks);
  if (!place) return null;
  if (place.kind === "hall") return { hall: true };
  const { built, head } = place;
  const kept = built.sheets.filter((sheet) => sheet?.bytes?.length);
  return {
    scene: exactBuffer(built.bytes),
    sheets: kept.map((sheet) => ({ key: sheet.key, bytes: exactBuffer(sheet.bytes) })),
    frame: head.frame,
    head,
    bare: built.bare || 0,
    textured: built.textured || 0,
    filled: built.filled || 0,
    ghost: place.ghost === true,
    gameSheets: kept.filter((sheet) => /^game:/.test(sheet.key)).length,
    ownSheets: kept.filter((sheet) => !/^game:/.test(sheet.key)).length,
  };
}
