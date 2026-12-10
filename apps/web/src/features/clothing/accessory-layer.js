/*
 * Аксессуар на нижнем слое: правило карточки (09.12.2026, владелец: «кобуры и прочие аксессуары лежат во вкладке «Верх», а должны в «Аксессуары»»).
 *
 * Слова и порядок решает `@modovik/clothing/accessory-kinds` (по компоненту, названию, тегам и подвиду); здесь — чтение карточки каталога и вердикт раз на
 * карточку: его спрашивают списки на тысячи вещей (полки каталога, счёт, индекс слотов мастерской, Главная). Модуль лёгкий — ни таксономии, ни проверки карточки
 * (стартовый кусок Главной берёт его же): блок одежды приходит от звавшего.
 */
import { accessoryKindOf } from "@modovik/clothing/accessory-kinds";

/* Подвид из блока карточки как он лежит в данных: `normalizeClothingCard` берёт только известные ключи, `subkind` в проверенный блок не попадает — читается из исходного. */
export const subkindOf = (mod) => {
  const raw = mod?.domain?.clothing || mod?.clothing;
  return raw && typeof raw.subkind === "string"
    ? raw.subkind.trim().toLowerCase()
    : "";
};

const verdicts = new WeakMap();

const decide = (block, mod) =>
  accessoryKindOf({
    component: block.component,
    names: [
      mod?.name,
      ...(Array.isArray(mod?.tags) ? mod.tags : []),
      ...(Array.isArray(block.replaces) ? block.replaces : []).map(
        (entry) => entry?.name,
      ),
    ],
    subkind: subkindOf(mod),
  }) !== null;

/**
 * Вещь категории «Верх» — на деле аксессуар (кобура, цепь, галстук, шарф, подтяжки, повязка…)? `block` — блок одежды карточки (проверенный или исходный: нужны `category`,
 * `component`, `replaces`), `mod` — сама карточка (название, теги, подвид). Другие категории — нет: у них свои полки.
 */
export function accessoryLayerOf(block, mod) {
  if (!block || block.category !== "tshirts") return false;
  if (mod === null || typeof mod !== "object") return decide(block, mod);
  if (!verdicts.has(mod)) verdicts.set(mod, decide(block, mod));
  return verdicts.get(mod);
}
