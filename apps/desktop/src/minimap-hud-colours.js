import fsp from "node:fs/promises";
import path from "node:path";
import { parseHudColours } from "./hudcolor-cover.js";

/*
 * Цвета полос мини-карты один к одному с игрой: фильм сам называет цвет полосы (`setHudColour(HUD_COLOUR_GREEN)`), а число берёт игра из `hudcolor.dat`.
 * Поэтому полосе, чей код просит цвет у игры, печь отдаёт запись таблицы той же сборки (часть «Цвета интерфейса» рядом), а нет её — штатной таблицы игры.
 * Полоса с литералом в коде фильма остаётся литералом (`minimap-script.js`).
 */

const HUD_TABLE_FILE = /(?:^|[\\/])hudcolor\.dat$/i;

/** Таблица цветов `hudcolor.dat` как `{ HUD_COLOUR_X: [r, g, b] }` — вид, который принимает окно (`hudColours`); пустая таблица — `null`. */
export function hudColourTable(bytes) {
  if (!bytes?.length) return null;
  const parsed = parseHudColours(new TextDecoder("utf-8").decode(bytes));
  const table = {};
  for (const [name, { r, g, b }] of parsed) {
    if (name.startsWith("HUD_COLOUR_")) table[name] = [r, g, b];
  }
  return Object.keys(table).length ? table : null;
}

async function readJson(file) {
  try {
    return JSON.parse(await fsp.readFile(file, "utf8"));
  } catch {
    return null;
  }
}

/** Байты `hudcolor.dat` из папки части; нет записи или файла — `null`. */
async function tableOf(home) {
  const root = path.resolve(home);
  const spec = await readJson(path.join(home, "mod.json"));
  const record = (spec?.files || []).find((item) => item?.source && HUD_TABLE_FILE.test(String(item.entry || item.target || item.source)));
  if (!record) return null;
  const file = path.resolve(home, record.source);
  if (file.startsWith(root + path.sep) === false) return null;
  try {
    return new Uint8Array(await fsp.readFile(file));
  } catch {
    return null;
  }
}

/** Таблица цветов той же сборки: часть «Цвета интерфейса» редукса, что и у мини-карты в `directory` (`part.json: redux`); соседа нет — `null`. */
export async function siblingHudColours({ directory, everySibling }) {
  if (typeof everySibling !== "function") return null;
  const own = await readJson(path.join(directory, "part.json"));
  const redux = typeof own?.redux === "string" && own.redux ? own.redux : "";
  if (!redux) return null;
  for (const [, home] of await everySibling()) {
    if (!home || path.resolve(home) === path.resolve(directory)) continue;
    const part = await readJson(path.join(home, "part.json"));
    if (part?.redux !== redux || part?.kind !== "hudcolor") continue;
    const table = hudColourTable(await tableOf(home));
    if (table) return table;
  }
  return null;
}
