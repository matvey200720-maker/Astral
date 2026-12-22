import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { readGfx } from "@modovik/gfx";
import { GPS_ICON_ENTRY } from "@modovik/minimap-contract/gps";
import {
  decodeTextureRef,
  readTextureDictionary,
} from "@modovik/rage-drawable";
import { inflateRawNode } from "@modovik/rpf7/node";
import { readBlipSpriteNames } from "./blip-icon-cells.js";
import { readSheets } from "./blip-icon-sheets.js";
import {
  ATLAS_FAMILY,
  ATLAS_NAME,
  STOCK_SHEET_DIMS,
  graftMissingBlips,
  staleSheetDeclarations,
} from "./minimap-old-blips.js";
import { uncompressedScaleform } from "./scaleform-swf.js";

/*
 * Значки новее таблицы чужого фильма мини-карты — проводка установки (21.12.2026; сам перенос — `minimap-old-blips.js`).
 *
 * Маршрут для `installPackageBatch` (`packages/install-engine/minimap-film-install.js`): получает фильм и словарь пакета,
 * берёт штатный фильм из игры игрока (`resolveMinimapBase`: живой архив или копия до Astral, не файл из поставки) и отдаёт
 * фильм с дописанными значками. Что не вышло, человеку не замалчивается: слово идёт полем `notice` строки установки (окно
 * переводит его по словарю `locales/ui-text/zone-interiors-list-1812.js`), подробности — в журнал.
 *
 * Выключателя нет: фильм, в таблице которого уже все значки игры, маршрут не меняет, а переносить без причины нечего.
 */

export const OLD_BLIPS_NOTICE_CODE = "minimap-old-blips";
export const OLD_BLIPS_NOTICE_PARTIAL =
  "В этой мини-карте нет картинок для части новых значков на карте — они не покажутся. Остальные значки добавлены.";
export const OLD_BLIPS_NOTICE_NONE =
  "Эта мини-карта сделана под старую игру: новые значки на карте с ней не покажутся.";
export const OLD_BLIPS_NOTICE_NO_BASE =
  "Новые значки на карте не добавлены: не нашлась штатная мини-карта игры. Проверь файлы игры в Steam и поставь эту мини-карту заново.";
/* Таблица не короче этого — фильм не «старый» ни для одной известной сборки игры (штатный фильм 12.08: 966 значков). */
const STOCK_BLIPS_FLOOR = 966;

/* Листы словаря пакета: размер и доля непрозрачных точек клетки; словарь не читается — бросает. */
export function sheetsOfDictionary(ytd) {
  const sheets = new Map();
  for (const ref of readTextureDictionary(ytd, {
    inflateRaw: inflateRawNode,
  })) {
    if (!/^blips_texturesheet/i.test(ref.name)) continue;
    const picture = decodeTextureRef(ref, { level: 0 });
    sheets.set(ref.name.toLowerCase(), {
      width: picture.width,
      height: picture.height,
      coverage: (rect) => {
        let total = 0;
        let solid = 0;
        for (let y = rect.y0; y < rect.y1; y += 1)
          for (let x = rect.x0; x < rect.x1; x += 1) {
            total += 1;
            if (picture.rgba[(y * picture.width + x) * 4 + 3] > 8) solid += 1;
          }
        return total ? solid / total : 0;
      },
    });
  }
  return sheets;
}

/*
 * Штатный словарь листов значков из игры игрока (для клеток, которым нет места на листах пакета): та же основа, что у штатного
 * фильма — живой архив, а если в нём уже чужая мини-карта каталога, то копия до неё (`game-scaleform-base.js`).
 */
export const MINIMAP_SHEETS_BASE = Object.freeze({
  memory: "minimap-sheet-bases",
  files: Object.freeze([
    { key: "ytd", entry: GPS_ICON_ENTRY, extension: "ytd" },
  ]),
  catalogOwns: (entry) =>
    entry.startsWith("x64/patch/data/cdimages/scaleform_minimap.rpf"),
  /* Листы — как у штатной игры: те же имена и размеры, DXT5; иначе клетки из него в чужой фильм не лягут. */
  verify: ({ ytd }) => {
    const sheets = readSheets(ytd);
    for (const [name, dims] of STOCK_SHEET_DIMS) {
      const sheet = sheets.get(name);
      if (!sheet) throw new Error(`в minimap.ytd игры нет листа ${name}`);
      if (sheet.width !== dims.width || sheet.height !== dims.height)
        throw new Error(
          `лист ${name} в minimap.ytd игры ${sheet.width}×${sheet.height}, ждали ${dims.width}×${dims.height}`,
        );
    }
  },
  memoryLabel: "проверенный ранее minimap.ytd этой игры",
  missing: "в архиве нет minimap.ytd",
  notFound: "Не удалось найти штатный словарь значков мини-карты игры.",
});

const sha256 = (buffer) => createHash("sha256").update(buffer).digest("hex");

/** Листы штатного словаря игрока (`readSheets`) из архива игры. */
async function readStockSheetsFromGame({ gameRoot, stateDir }) {
  const { resolveGameScaleformBase } = await import("./game-scaleform-base.js");
  const base = await resolveGameScaleformBase(
    { gameRoot, stateDir },
    MINIMAP_SHEETS_BASE,
  );
  return readSheets(await fs.readFile(base.ytdFile));
}

/** `minimap.ytd` пакета с текстурой атласа рядом со штатными листами (`ytd-texture-set`, DXT5 без mip, как у остальных). */
async function addAtlasToDictionary({
  ytd,
  atlas,
  gameRoot,
  stateDir,
  ytdFamily,
}) {
  const directory = path.join(stateDir, "minimap-blips-work", randomUUID());
  await fs.mkdir(directory, { recursive: true });
  try {
    const input = path.join(directory, "minimap.ytd");
    const source = path.join(directory, `${ATLAS_NAME}.dds`);
    const output = path.join(directory, "minimap-out.ytd");
    await fs.writeFile(input, ytd);
    await fs.writeFile(source, atlas.dds);
    await ytdFamily({
      input,
      output,
      family: ATLAS_FAMILY,
      textures: [{ texture: ATLAS_NAME, source, sha256: sha256(atlas.dds) }],
      gameRoot,
      edition: "Legacy",
    });
    return await fs.readFile(output);
  } finally {
    await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
  }
}

/* Перечитать готовый словарь: атлас лёг, прежние листы пакета на месте, размеры те же. */
function checkDictionary({ before, after, atlas }) {
  const wanted = new Map(
    [...before].map(([name, sheet]) => [
      name,
      `${sheet.width}x${sheet.height}`,
    ]),
  );
  const have = sheetsOfDictionary(after);
  for (const [name, size] of wanted) {
    const sheet = have.get(name);
    if (!sheet || `${sheet.width}x${sheet.height}` !== size)
      throw new Error(`после правки лист ${name} не тот`);
  }
  const picture = readAtlasTexture(after);
  if (
    !picture ||
    picture.width !== atlas.width ||
    picture.height !== atlas.height
  )
    throw new Error(
      "после правки в словаре нет атласа значков нужного размера",
    );
}

function readAtlasTexture(ytd) {
  for (const ref of readTextureDictionary(ytd, { inflateRaw: inflateRawNode }))
    if (ref.name.toLowerCase() === ATLAS_NAME)
      return { width: ref.width, height: ref.height };
  return null;
}

/* Объявляет ли фильм пакета какой-то лист значков не так, как штатный (кандидат на починку объявления). */
function declaresOtherSheets(film, stock) {
  try {
    const sheetsOf = (buffer) => ({
      externals: new Map(
        [...readGfx(uncompressedScaleform(buffer)).externalImages.values()].map(
          (image) => [String(image.exportName || "").toLowerCase(), image],
        ),
      ),
    });
    return staleSheetDeclarations(sheetsOf(film), sheetsOf(stock)).length > 0;
  } catch {
    return false;
  }
}

const reasonsOf = (skipped) =>
  [...new Set(skipped.map((item) => item.reason.replace(/\d+×\d+/g, "N×N")))]
    .slice(0, 3)
    .join("; ");

/**
 * `gameRoot`, `stateDir` — игра и состояние Astral; `note(строка)` — журнал; `notify({ code, text })` — слово человеку.
 * `tools` заменяют чтение штатного фильма и листов в тестах.
 */
export function appMinimapBlipsRoute({
  gameRoot,
  stateDir,
  note = () => {},
  notify = () => {},
  tools = {},
} = {}) {
  if (!gameRoot || !stateDir) return null;
  const say = (text) => notify({ code: OLD_BLIPS_NOTICE_CODE, text });
  return {
    note,
    async graft({ packageId, film, ytd }) {
      let names;
      try {
        names = readBlipSpriteNames(readGfx(uncompressedScaleform(film)));
      } catch {
        return { film: null };
      }
      if (!names?.length) return { film: null };
      let stock;
      try {
        stock = await (
          tools.readStockFilm ||
          (async () => {
            const { resolveMinimapBase } =
              await import("./minimap-customizer.js");
            return fs.readFile(
              (await resolveMinimapBase({ gameRoot, stateDir })).gfxFile,
            );
          })
        )({ gameRoot, stateDir });
      } catch (error) {
        note(
          `Мини-карта ${packageId}: штатный фильм не найден, значки не дописаны (${error?.message || error}).`,
        );
        if (names.length < STOCK_BLIPS_FLOOR) say(OLD_BLIPS_NOTICE_NO_BASE);
        return { film: null };
      }
      let sheets;
      if (ytd) {
        try {
          sheets = (tools.sheetsOf || sheetsOfDictionary)(ytd);
        } catch (error) {
          note(
            `Мини-карта ${packageId}: словарь minimap.ytd не читается, значки не дописаны (${error?.message || error}).`,
          );
          say(OLD_BLIPS_NOTICE_NONE);
          return { film: null };
        }
      }
      /* Таблица не короче штатной — пересаживать нечего, штатный словарь не читаем. */
      let stockNames = null;
      try {
        stockNames = readBlipSpriteNames(readGfx(uncompressedScaleform(stock)));
      } catch {
        /* Нечитаемый штатный фильм назовёт сама пересадка. */
      }
      const full = Boolean(stockNames && names.length >= stockNames.length);
      /* Полная таблица с объявлениями листов как у игры — чинить нечего. */
      if (full && !declaresOtherSheets(film, stock)) return { film: null };
      /* Штатные листы игрока — для клеток, которым нет места на листах пакета (лист другого размера, клетка пуста). */
      let stockSheets = null;
      if (ytd && sheets) {
        try {
          stockSheets = await (
            tools.readStockSheets || readStockSheetsFromGame
          )({
            gameRoot,
            stateDir,
          });
        } catch (error) {
          note(
            `Мини-карта ${packageId}: штатный minimap.ytd игры не прочитан, клетки без места на листах пакета не берутся (${error?.message || error}).`,
          );
        }
      }
      const options = { sheets, stockDims: tools.stockDims };
      let result = graftMissingBlips(film, stock, { ...options, stockSheets });
      let dictionary = null;
      if (result.changed && result.atlas) {
        try {
          const ytdFamily =
            tools.ytdFamily ||
            (await import("./rpf-composer.js")).setYtdTextureFamily;
          dictionary = await addAtlasToDictionary({
            ytd,
            atlas: result.atlas,
            gameRoot,
            stateDir,
            ytdFamily,
          });
          (tools.checkDictionary || checkDictionary)({
            before: sheets,
            after: dictionary,
            atlas: result.atlas,
          });
        } catch (error) {
          /* Фильм ссылается на текстуру атласа: без неё в словаре его ставить нельзя — пересадка без атласа. */
          note(
            `Мини-карта ${packageId}: атлас значков не лёг в словарь пакета (${error?.message || error}); дописываются только значки с местом на листах пакета.`,
          );
          dictionary = null;
          result = graftMissingBlips(film, stock, options);
        }
      }
      const redeclared = (result.repaired || [])
        .map((item) => `${item.sheet} ${item.from.height}→${item.to.height}`)
        .join(", ");
      if (redeclared)
        note(
          `Мини-карта ${packageId}: объявление листа приведено к игре (${redeclared}) — значки этих листов больше не режутся.`,
        );
      if (!result.changed || !result.grafted) {
        if (/не короче/.test(result.reason || ""))
          return { film: result.changed ? result.buffer : null };
        note(
          `Мини-карта ${packageId}: значки не дописаны — ${result.reason}${result.skipped?.length ? ` (${reasonsOf(result.skipped)})` : ""}.`,
        );
        say(OLD_BLIPS_NOTICE_NONE);
        return { film: result.changed ? result.buffer : null };
      }
      note(
        `Мини-карта ${packageId}: в фильме было значков ${names.length}, дописано ${result.grafted}` +
          (result.skipped.length
            ? `, без картинки осталось ${result.skipped.length} (${reasonsOf(result.skipped)})`
            : "") +
          (dictionary
            ? `; из штатного словаря игры в атлас взято клеток: ${result.atlas.cells}`
            : "") +
          ".",
      );
      if (result.skipped.length) say(OLD_BLIPS_NOTICE_PARTIAL);
      return { film: result.buffer, ytd: dictionary };
    },
  };
}

/**
 * Провод установщика (`installer-ipc.js`): журнал и слово человеку. Недостающие значки дописываются, когда пакет несёт
 * мини-карту со старой таблицей (21.12.2026).
 */
export const minimapBlipsRouteOf = ({
  game,
  stateDir,
  appLog,
  sendProgress,
  operationId,
}) =>
  appMinimapBlipsRoute({
    gameRoot: game.path,
    stateDir,
    note: (message) => {
      console.warn(`[astral] ${message}`);
      appLog.record({ level: "warn", source: "install", message });
    },
    notify: (notice) => sendProgress({ operationId, notice }),
  });
