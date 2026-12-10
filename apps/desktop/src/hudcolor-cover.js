/*
 * Цвета интерфейса редукса (HALLOWEN 240, 13.11.2026).
 *
 * Часть — один файл `common/data/ui/hudcolor.dat`: таблица именованных цветов интерфейса игры (полосы здоровья и брони, метки
 * карты, подсветка меню). Здесь — разбор таблицы и сравнение с игрой: какие цвета автор изменил (для кадра мини-карты).
 */

/** Где в игре лежит штатная таблица: обновление главнее (его и читает игра), затем базовый архив. */
export const STOCK_HUDCOLOR_PLACES = Object.freeze([
  "update/update.rpf:common/data/ui/hudcolor.dat",
  "common.rpf:data/ui/hudcolor.dat",
]);

/** Глубже стольких ссылок цвет на цвет таблица не ходит (в игре — одна-две). */
const LINK_DEPTH = 8;

/**
 * Таблица цветов раздела `[HD]` (его читает игра на ПК): `Map имя → { r, g, b, a }` в порядке файла. Строка-ссылка
 * (`HUD_COLOUR_X  HUD_COLOUR_Y`) получает цвет того, на кого ссылается; ссылка в никуда — пропускается.
 */
export function parseHudColours(text) {
  const direct = new Map();
  const links = new Map();
  let section = "";
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const head = /^\[([^\]]+)\]/.exec(line);
    if (head) {
      section = head[1].toUpperCase();
      continue;
    }
    if (section && section !== "HD") continue;
    const [name, link, ...rest] = line.split(/\s+/);
    if (!/^[A-Z0-9_]+$/i.test(name) || !link) continue;
    if (link.toUpperCase() === "RGBA") {
      const [r, g, b, a = 255] = rest.map(Number);
      if (
        ![r, g, b, a].every(
          (value) => Number.isInteger(value) && value >= 0 && value <= 255,
        )
      )
        continue;
      direct.set(name, { r, g, b, a });
    } else links.set(name, link);
  }
  const colours = new Map();
  const resolve = (name, depth = 0) =>
    direct.get(name) ||
    (depth < LINK_DEPTH && links.has(name)
      ? resolve(links.get(name), depth + 1)
      : null);
  for (const name of new Set([...direct.keys(), ...links.keys()])) {
    const colour = resolve(name);
    if (colour) colours.set(name, colour);
  }
  return colours;
}

const distance = (left, right) =>
  Math.max(
    Math.abs(left.r - right.r),
    Math.abs(left.g - right.g),
    Math.abs(left.b - right.b),
    Math.abs(left.a - right.a),
  );

/** Что автор изменил: `[{ name, from, to, delta }]` в порядке файла автора; `from: null` — цвета в игре нет (новый). */
export function changedHudColours(author, stock) {
  const changes = [];
  for (const [name, to] of author) {
    const from = stock.get(name) || null;
    const delta = from ? distance(from, to) : 255;
    if (delta > 0) changes.push({ name, from, to, delta });
  }
  return changes;
}

/**
 * Цвета, которые на кадре мини-карты видны: полосы здоровья и брони с их дорожками (штатный фильм красит их `HUD_COLOUR_GREEN` и `HUD_COLOUR_BLUE`). Красный (полоса при малом
 * здоровье) кадр с демо-состоянием (здоровье 75) не рисует — его изменение на обложке не видно, и обложки из-за него нет.
 */
export const MINIMAP_HUD_NAMES = Object.freeze(["HUD_COLOUR_GREEN", "HUD_COLOUR_BLUE"]);

/**
 * Цвет вспышки урона: штатный фильм красит её `HUD_COLOUR_DAMAGE` (`Colourise(healthHitMC, …)` в `SETUP_HEALTH_ARMOUR`; `HUD_COLOUR_RADAR_DAMAGE` фильм не называет вовсе).
 * Её видно только в момент попадания — отдельный кадр мини-карты (`hitFlash`).
 */
export const MINIMAP_FLASH_NAMES = Object.freeze(["HUD_COLOUR_DAMAGE"]);

/**
 * Что часть меняет на мини-карте: `palette` — изменённые цвета полос `{ имя: [r, g, b] }`, `flash` — то же для вспышки урона (их получает окно),
 * `changed` — все имена, что автор изменил против игры.
 */
export function minimapHudChanges(authorBytes, stockBytes) {
  const decode = (bytes) => new TextDecoder("utf-8").decode(bytes);
  const changes = changedHudColours(parseHudColours(decode(authorBytes)), parseHudColours(decode(stockBytes)));
  const palette = {};
  const flash = {};
  for (const { name, from, to } of changes) {
    /* Изменилась одна прозрачность — окно красит в те же три числа, кадр от игры не отличается. */
    const sameRgb = from && from.r === to.r && from.g === to.g && from.b === to.b;
    if (sameRgb) continue;
    if (MINIMAP_HUD_NAMES.includes(name)) palette[name] = [to.r, to.g, to.b];
    if (MINIMAP_FLASH_NAMES.includes(name)) flash[name] = [to.r, to.g, to.b];
  }
  return { palette, flash, changed: changes.map((change) => change.name) };
}
