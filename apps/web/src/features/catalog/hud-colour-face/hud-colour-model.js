import { GPS_STOCK_HUD } from "@modovik/minimap-contract/gps";
import { HUD_PALETTE } from "../part-covers/minimap-script.js";

/*
 * Плитка пака «Цвета интерфейса» на языке игрока (12.12.2026, просьба владельца: «вкладку шрифт и hud сделать визуально карточки лучше и понятней»).
 *
 * Пак — один файл `hudcolor.dat`: таблица именованных цветов интерфейса игры. Внутренние имена (`HUD_COLOUR_RADAR_DAMAGE`) человеку ничего не говорят, поэтому здесь
 * каждое имя, которое человек видит в игре, получает название по месту («Урон на радаре», «Метка маршрута», «Здоровье»), а остальные уходят в «ещё N цветов».
 * Данные — только из пака: `mod.domain.hudcolor.changes` (`[{ name, from, to }]`, `from` — цвет игры или `null`, `to` — цвет автора, оба `[r, g, b]`). Нет данных —
 * плитка рисует свою обычную картинку, ничего не выдумывая.
 *
 * Названия лежат русскими ключами словаря окна и переводятся при показе (`labelOf`), а не при загрузке модуля.
 */

/** Группы по порядку показа. `title` — ключ словаря. */
export const HUD_GROUPS = Object.freeze([
  { id: "map", title: "На мини-карте" },
  { id: "marks", title: "Метки и маршрут" },
  { id: "menu", title: "Меню и значки" },
  { id: "players", title: "Игроки" },
]);

/* Что человек видит в игре под каждым именем: ключ словаря, группа и порядок внутри группы. Оттенки метки (светлый и тёмный) идут одним элементом с главным цветом. */
const ELEMENTS = Object.freeze([
  { id: "health", label: "Полоса здоровья", group: "map", names: ["HUD_COLOUR_GREEN"] },
  { id: "armour", label: "Полоса брони", group: "map", names: ["HUD_COLOUR_BLUE"] },
  { id: "low-health", label: "Мало здоровья", group: "map", names: ["HUD_COLOUR_RED"] },
  { id: "radar-health", label: "Здоровье на радаре", group: "map", names: ["HUD_COLOUR_RADAR_HEALTH"] },
  { id: "radar-armour", label: "Броня на радаре", group: "map", names: ["HUD_COLOUR_RADAR_ARMOUR"] },
  { id: "radar-damage", label: "Урон на радаре", group: "map", names: ["HUD_COLOUR_RADAR_DAMAGE"] },
  { id: "damage", label: "Вспышка урона", group: "map", names: ["HUD_COLOUR_DAMAGE"] },
  { id: "north", label: "Север на радаре", group: "map", names: ["HUD_COLOUR_NORTH_BLUE"] },
  { id: "pickup", label: "Предметы на радаре", group: "map", names: ["HUD_COLOUR_PICKUP"] },
  { id: "waypoint", label: "Метка маршрута", group: "marks", names: ["HUD_COLOUR_WAYPOINT", "HUD_COLOUR_WAYPOINTLIGHT", "HUD_COLOUR_WAYPOINTDARK"] },
  { id: "pause", label: "Меню паузы", group: "menu", names: ["HUD_COLOUR_PAUSE_SINGLEPLAYER"] },
  { id: "social-club", label: "Social Club", group: "menu", names: ["HUD_COLOUR_SOCIAL_CLUB"] },
  { id: "darts", label: "Дартс", group: "menu", names: ["HUD_COLOUR_DARTS"] },
  { id: "online", label: "Цвет онлайна", group: "menu", names: ["HUD_COLOUR_FREEMODE"] },
  { id: "gold", label: "Золотые надписи", group: "menu", names: ["HUD_COLOUR_MENU_YELLOW"] },
  { id: "purple-dark", label: "Тёмно-фиолетовый", group: "menu", names: ["HUD_COLOUR_PURPLEDARK"] },
]);

const ELEMENT_OF = new Map(ELEMENTS.flatMap((element) => element.names.map((name) => [name, element])));
const PLAYER_NAME = /^HUD_COLOUR_NET_PLAYER\d+$/;

const triple = (value) => (Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every((channel) => Number.isFinite(channel)) ? value.slice(0, 3).map((channel) => Math.max(0, Math.min(255, Math.round(channel)))) : null);
const hexRgb = (hex) => (/^#[0-9a-f]{6}$/i.test(hex || "") ? [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) : null);

/** Цвет `[r, g, b]` как `#rrggbb`. */
export const hexOfRgb = (rgb) => `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;

/** Цвет игры по имени, если он известен приложению (метка и полосы мини-карты): `[r, g, b]` или `null`. */
const stockOf = (name) => hexRgb(GPS_STOCK_HUD[name]) || (HUD_PALETTE[name] ? [...HUD_PALETTE[name]] : null);

const sameRgb = (left, right) => Boolean(left && right && left.every((channel, at) => channel === right[at]));

/** Изменения пака из данных каталога; нет их или они не разобрались — пустой список. */
export function hudChangesOf(mod) {
  const list = mod?.domain?.hudcolor?.changes;
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const changes = [];
  for (const row of list) {
    const name = typeof row?.name === "string" ? row.name : "";
    const to = triple(row?.to);
    if (!/^HUD_COLOUR_[A-Z0-9_]+$/.test(name) || !to || seen.has(name)) continue;
    seen.add(name);
    const from = triple(row?.from) || stockOf(name);
    if (sameRgb(from, to)) continue;
    changes.push({ name, from, to });
  }
  return changes;
}

/**
 * Плитка из изменений: `{ items, others, total }`.
 *   items  — элементы, которые человек узнает в игре, по порядку групп: `{ id, label, group, to, from, tones }` (`to` — главный цвет автора, `from` — цвет игры или `null`,
 *            `tones` — все цвета элемента, у метки их три);
 *   others — цвета, которым названия по месту нет (`[{ name, to }]`) и цвета игроков одним числом в `players`.
 */
export function hudFaceModel(changes) {
  const byId = new Map();
  const others = [];
  let players = 0;
  for (const change of changes) {
    if (PLAYER_NAME.test(change.name)) {
      players += 1;
      continue;
    }
    const element = ELEMENT_OF.get(change.name);
    if (!element) {
      others.push({ name: change.name, to: change.to });
      continue;
    }
    const found = byId.get(element.id) || { id: element.id, label: element.label, group: element.group, order: ELEMENTS.indexOf(element), to: null, from: null, tones: [] };
    const main = change.name === element.names[0];
    if (main || !found.to) {
      found.to = change.to;
      found.from = change.from;
    }
    found.tones.push(change.to);
    byId.set(element.id, found);
  }
  const groupOrder = new Map(HUD_GROUPS.map((group, at) => [group.id, at]));
  const items = [...byId.values()].sort((left, right) => groupOrder.get(left.group) - groupOrder.get(right.group) || left.order - right.order);
  return { items, others, players, total: changes.length };
}

/** Есть ли что показывать: пак изменил хотя бы один цвет, известный по имени, или у него есть цвета игроков. */
export const hudFaceHasData = (model) => model.items.length > 0 || model.players > 0;
