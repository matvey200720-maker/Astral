import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { retargetDigitFonts } from "@modovik/gfx";
import { digitlessFaces } from "@modovik/gfx/fonts";
import { extractRpfEntry } from "./rpf-composer.js";

/*
 * Цифры HP и брони мини-карты автора — шрифтом с цифрами (13.12.2026, слово владельца: «Да, перешивать»).
 *
 * У части редуксов (Kray V2, OBO, Tresk, BUBLIK, GODMODE…) поле цифр над полосами набрано `$GTAVLeaderboard` — шрифтом значков игры: в чистой игре
 * «100» выходило «<□□», «50» — «□□». При установке наша копия `minimap.gfx` получает в этих полях `$Font2_cond` (цифры полос штатной мини-карты);
 * остальное в файле автора — байт в байт (`@modovik/gfx`: `retargetDigitFonts`, меняются только номера шрифта полей). Какой шрифт без цифр —
 * решает библиотека шрифтов игры игрока тем же признаком, что и обложка (`@modovik/gfx/fonts`: `isDigitFont`).
 *
 * Стоит там, где слои складываются в архив (`resource-composition.js`, сборщик `minimapDigitFontGuard`), — через него идут моды каталога,
 * части редуксов, снятие и «Починить»: снятие собирает архив из оставшихся слоёв, и прежний файл возвращается сам. Работы мастерской
 * перешивает сборка пакета мини-карты (`minimap-gfx-compiler.js: buildMinimapPatch`, `digitlessFaces`).
 */

export const MINIMAP_GFX_NAME = /(^|\/)minimap\.gfx$/i;

/** Где игра берёт шрифты HUD: обновление главнее базового архива. */
export const DIGIT_FONT_PLACES = Object.freeze([
  {
    archive: "update/update.rpf",
    entry: "x64/data/cdimages/scaleform_platform_pc.rpf/font_lib_efigs_pc.gfx",
  },
  {
    archive: "x64b.rpf",
    entry: "data/cdimages/scaleform_platform_pc.rpf/font_lib_efigs_pc.gfx",
  },
]);

/** Папка готовых перешитых файлов в хранилище установки: память сборщика, её убирает `cache-housekeeping.js` (`_…-composites`). */
export const MINIMAP_DIGITS_STORE = "_minimap-digits-composites";

const MAX_GFX = 64 * 1024 * 1024;
const faces = new Map();
const told = new Set();

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/* Библиотека шрифтов игры байтами: первое место, которое читается; ни одного — null. */
async function readFontLibrary(gameRoot, extract = extractRpfEntry) {
  const scratch = path.join(os.tmpdir(), `astral-digit-font-${randomUUID()}`);
  await fs.mkdir(scratch, { recursive: true });
  try {
    for (const place of DIGIT_FONT_PLACES) {
      const output = path.join(scratch, path.basename(place.entry));
      try {
        await extract({
          archivePath: path.join(gameRoot, place.archive),
          entry: place.entry,
          output,
          gameRoot,
          edition: "Legacy",
        });
        return new Uint8Array(await fs.readFile(output));
      } catch {
        /* следующее место */
      }
    }
    return null;
  } finally {
    await fs.rm(scratch, { recursive: true, force: true }).catch(() => {});
  }
}

/** Шрифты без цифр в игре игрока (`Set` имён); библиотека не прочиталась — null. Ответ запоминается на папку игры. */
export async function gameDigitlessFaces(
  gameRoot,
  { readLibrary = readFontLibrary } = {},
) {
  if (!gameRoot) return null;
  const key = path.resolve(String(gameRoot)).toLowerCase();
  if (!faces.has(key)) {
    faces.set(
      key,
      (async () => {
        const library = await readLibrary(gameRoot).catch(() => null);
        if (!library) return null;
        try {
          return digitlessFaces(library);
        } catch {
          return null;
        }
      })(),
    );
  }
  const answer = await faces.get(key);
  if (answer === null) faces.delete(key);
  return answer;
}

/**
 * Вызов движка для записи слоя: `null` — класть файл автора как есть; `{ source, sha256, fields }` — класть перешитую копию.
 * Аргументы: `{ entry, source, sha256, modId, gameRoot, store }` (`store` — папка памяти внутри хранилища установки). `readLibrary` — подмена для тестов.
 */
export async function guardMinimapDigitFonts(
  { entry, source, sha256: hash, modId, gameRoot, store } = {},
  { readLibrary } = {},
) {
  if (!MINIMAP_GFX_NAME.test(String(entry || "")) || !source || !store)
    return null;
  /* Файл слоя не читается — отказ, как у сторожа моделей: сборка без него всё равно не пройдёт. */
  const stat = await fs.stat(source);
  if (!stat.isFile() || stat.size > MAX_GFX) return null;
  const bytes = new Uint8Array(await fs.readFile(source));
  const own = hash ? String(hash).toLowerCase() : sha256(bytes);
  const digitless = await gameDigitlessFaces(
    gameRoot,
    readLibrary ? { readLibrary } : {},
  );
  if (!digitless?.size) return null;
  let built;
  try {
    built = retargetDigitFonts(bytes, { digitless });
  } catch {
    return null;
  }
  if (!built) return null;
  const out = path.join(store, `${own}.gfx`);
  const ready = await fs.readFile(out).catch(() => null);
  if (!ready || sha256(ready) !== sha256(built.bytes)) {
    await fs.mkdir(store, { recursive: true });
    const temp = `${out}.${randomUUID()}.part`;
    await fs.writeFile(temp, built.bytes);
    await fs.rename(temp, out);
  }
  if (!told.has(own)) {
    told.add(own);
    console.warn(
      `[astral] Цифры HP и брони мини-карты перешиты на шрифт с цифрами (мод ${modId || "?"}): ${built.fields.map((field) => `${field.side} ${field.from} → ${field.to}`).join(", ")}.`,
    );
  }
  return { source: out, sha256: sha256(built.bytes), fields: built.fields };
}
