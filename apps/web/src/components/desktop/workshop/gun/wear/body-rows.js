/*
 * Строки «Тела персонажа» (одежда V1, слово владельца 11.12.2026 к альфе 155: «моя татуировка добавится, я её могу удалить … на каждой
 * татуировке карандашик … все мои каляки-маляки я мог отключать и возвращать в исходное»).
 *
 * Всё, что лежит на теле, — своей строкой, ничего не красит тело молча:
 *  - тату игры и блэкворк — строка на ключ (`layer.tattoo`, с двойником за швом); своё, дорисованное поверх (`layer.over` = ключ), едет
 *    в той же строке, и «Вернуть как было» снимает только его;
 *  - своя тату (`layer.own`) — строка на ярлык: её слои на разных частях тела — одна тату;
 *  - остальной слой тела (роспись кистью без ярлыка, картинка, надпись, перекраска) — строка на слой;
 *  - наклейка (эмблема, надпись на модели) — строка на наклейку.
 * Глаз строки — видимость всех её слоёв: выключенное не уходит и в игру (`tattooPartsOf` берёт только видимые слои).
 */

import { TATTOO_ZONES, zoneOfMaterial } from "@modovik/clothing/tattoo-zones";
import { tr } from "../../../../../locales/ui.js";
import { fill } from "../gun-copy.js";

const zoneLabel = (material) =>
  tr(TATTOO_ZONES[zoneOfMaterial(material)]?.label || "Тело");

/* Имена слоёв по умолчанию хранятся по-русски («Роспись», «Картинка») — на экране они на языке окна; своё имя остаётся как есть. */
const shownName = (name, fallback) => tr(String(name || "").trim() || fallback);

const join = (zones) => [...new Set(zones)].join(", ");

/* «Своя тату 3» — имя по умолчанию с номером: если слой заведён при русском окне, в другом языке строка переводится, а своё имя остаётся как есть. */
const ownName = (name) => {
  const number = /^Своя тату (\d+)$/.exec(String(name || "").trim())?.[1];
  return number
    ? fill(tr("Своя тату {n}"), { n: number })
    : shownName(name, "Своя тату");
};

/**
 * Строки тела по проекту: `[{ key, kind, title, zone, visible, layers: [{ material, id }], stickers: [id], tattoo, own, over }]`.
 * `kind`: `tattoo` (тату игры, блэкворк), `own` (своя тату), `layer` (отдельный слой), `sticker`. `over` — сколько своих слоёв поверх тату.
 */
export function bodyRowsOf(project) {
  const rows = [];
  const byKey = new Map();
  const rowFor = (key, make) => {
    if (!byKey.has(key)) {
      const row = make();
      byKey.set(key, row);
      rows.push(row);
    }
    return byKey.get(key);
  };
  const tattooKeys = new Set();
  for (const material of project?.materials || [])
    for (const layer of material.layers || [])
      if (layer.tattoo) tattooKeys.add(layer.tattoo);

  for (const material of project?.materials || [])
    for (const layer of material.layers || []) {
      const place = { material: material.name, id: layer.id };
      const zone = zoneLabel(material.name);
      const shown = layer.visible !== false;
      let row;
      if (layer.tattoo) {
        row = rowFor(`tattoo:${layer.tattoo}`, () => ({
          key: `tattoo:${layer.tattoo}`,
          kind: "tattoo",
          tattoo: layer.tattoo,
          title: layer.name,
          zones: [],
          layers: [],
          stickers: [],
          over: 0,
          shown: [],
        }));
        /* У тату через шов два слоя: в строке — имя основного, а не двойника («… · за швом»), он короче. */
        if (!row.title || String(layer.name).length < String(row.title).length)
          row.title = layer.name;
      } else if (layer.over && tattooKeys.has(layer.over)) {
        row = rowFor(`tattoo:${layer.over}`, () => ({
          key: `tattoo:${layer.over}`,
          kind: "tattoo",
          tattoo: layer.over,
          title: "",
          zones: [],
          layers: [],
          stickers: [],
          over: 0,
          shown: [],
        }));
        row.over += 1;
      } else if (layer.own) {
        row = rowFor(`own:${layer.own}`, () => ({
          key: `own:${layer.own}`,
          kind: "own",
          own: layer.own,
          title: ownName(layer.name),
          zones: [],
          layers: [],
          stickers: [],
          over: 0,
          shown: [],
        }));
      } else {
        row = rowFor(`layer:${material.name}:${layer.id}`, () => ({
          key: `layer:${material.name}:${layer.id}`,
          kind: "layer",
          layerKind: layer.kind,
          title: shownName(layer.name, "Роспись"),
          zones: [],
          layers: [],
          stickers: [],
          over: 0,
          shown: [],
        }));
      }
      row.layers.push(place);
      row.zones.push(zone);
      row.shown.push(shown);
    }

  for (const sticker of project?.stickers || []) {
    rows.push({
      key: `sticker:${sticker.id}`,
      kind: "sticker",
      title:
        String(sticker.text || "").trim() || shownName(sticker.name, "Эмблема"),
      zones: [],
      layers: [],
      stickers: [sticker.id],
      over: 0,
      shown: [sticker.visible !== false],
    });
  }

  return rows.map(({ zones, shown, ...row }) => ({
    ...row,
    title: String(row.title || "").trim() || tr("Тату"),
    zone: join(zones),
    /* Строка видна, пока видно хоть что-то из её слоёв: глаз выключает все разом. */
    visible: shown.some(Boolean),
  }));
}

/** Строка по ключу. */
export const bodyRowOf = (project, key) =>
  bodyRowsOf(project).find((row) => row.key === key) || null;

/** Своё, дорисованное поверх тату игры `key`: `[{ material, id }]`. */
export function overLayersOf(project, key) {
  const out = [];
  for (const material of project?.materials || [])
    for (const layer of material.layers || [])
      if (!layer.tattoo && layer.over === key)
        out.push({ material: material.name, id: layer.id });
  return out;
}

/* Часть тела, на которой начинается своя тату, — по разделу «Где на теле» сетки тату: руки и ноги — с левой, грим — голова. */
const OWN_START = Object.freeze({
  torso: "tattoo_torso",
  arms: "tattoo_arm_left",
  legs: "tattoo_leg_left",
  makeup: "tattoo_head",
  blackwork: "tattoo_arm_left",
});
export const ownTattooStart = (section) =>
  OWN_START[section] || OWN_START.torso;

/** Номер следующей своей тату: «Своя тату 3». */
export function nextOwnNumber(project) {
  const marks = new Set();
  for (const material of project?.materials || [])
    for (const layer of material.layers || [])
      if (layer.own) marks.add(layer.own);
  return marks.size + 1;
}
