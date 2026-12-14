/*
 * «Удаление объектов» (каталог → Оптимизация, владелец 13.12.2026): плотный список переключателей без картинок, по смыслу.
 *
 * Список не выдуман: каждая строка — часть из прежних семи карточек мастерской (`@modovik/optimizer/cards.js`), то есть то, что
 * установщик умеет на самом деле — переключатель настроек игры (`kind: "tweak"`) или слой из файлов игры (`kind: "layer"`).
 * Группы — другой разрез тех же частей: карточка собирала их по тому, что видно в кадре, группа — по тому, что человек хочет
 * выключить. Часть остаётся в своей карточке и ставится её работой очереди (`optimizer-sync.js`): ничего нового в установке нет.
 *
 * Тест `optimization-objects.test.js` держит порядок: каждая часть раздела — в одной группе, лишних нет.
 */
import {
  OPTIMIZATION_CARDS,
  optimizationCardOf,
  optimizationCardParts,
} from "@modovik/optimizer/cards.js";

const tweak = (id) => Object.freeze({ kind: "tweak", id });
const layer = (id) => Object.freeze({ kind: "layer", id });
const group = (id, title, parts) =>
  Object.freeze({ id, title, parts: Object.freeze(parts) });

/* Подписи групп — русские ключи словаря (`tr`), перевод — на месте отрисовки. */
export const OBJECT_GROUPS = Object.freeze([
  group("streets", "Улицы и мусор", [
    tweak("street-litter"),
    layer("litter-small"),
    layer("litter-large"),
    layer("street-dirt"),
    tweak("street-debris-thinning"),
    tweak("street-sea-clutter"),
  ]),
  group("shops", "Магазины", [layer("shelf-goods")]),
  group("vehicles", "Транспорт", [
    layer("car-dirt"),
    layer("wheel-smoke"),
    tweak("vehicle-detail-distance"),
    tweak("vehicle-light-fade"),
    tweak("vehicle-reflections"),
  ]),
  group("peds", "Прохожие", [
    tweak("ped-detail-distance"),
    tweak("ped-light-cost"),
  ]),
  group("vegetation", "Растительность и трава", [
    layer("grass"),
    layer("lawn-grass"),
    tweak("vegetation-remove-small"),
    tweak("vegetation-thinning"),
    tweak("vegetation-distance"),
    tweak("grass-quality"),
  ]),
  group("distance", "Дальние объекты и огни", [
    tweak("street-prop-distance"),
    tweak("light-distance"),
    tweak("distant-city-lights"),
    tweak("building-lod-lights"),
  ]),
  group("shadows", "Тени", [tweak("light-shadows"), tweak("particle-shadows")]),
  group("weather", "Погода", [
    tweak("rain-particles"),
    tweak("rain-puddle-ripples"),
    tweak("light-volumetric"),
  ]),
  group("effects", "Эффекты", [
    layer("particles"),
    layer("ambient"),
    layer("ambient-region"),
    layer("bullet-impacts"),
    layer("collision-particles"),
    layer("decals"),
    layer("explosion-shake"),
    layer("drug-effects"),
    layer("damage-screen"),
  ]),
]);

/** Все части списка по порядку групп: `{ kind, id, group }`. */
export const OBJECT_PARTS = Object.freeze(
  OBJECT_GROUPS.flatMap((entry) =>
    entry.parts.map((part) => Object.freeze({ ...part, group: entry.id })),
  ),
);

/** Карточка раздела, чьей работой очереди ставится часть. Нет такой части в разделе — `null`. */
export const cardOfObjectPart = (part) => optimizationCardOf(part.id);

/** Все части разделов-карточек (то, что обязан покрывать список): для сверки в тесте. */
export const SECTION_PARTS = Object.freeze(
  OPTIMIZATION_CARDS.flatMap((card) =>
    optimizationCardParts(card).map((part) => `${part.kind}:${part.id}`),
  ),
);
