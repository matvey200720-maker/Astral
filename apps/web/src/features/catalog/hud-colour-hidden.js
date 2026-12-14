/*
 * Цвета интерфейса (HUD) убраны из Astral (слово владельца 13.12.2026: «цвет худа не нужен», 14.12: «и в редуксах он не идет»): их нет ни карточкой на полках,
 * в поиске и на Главной, ни частью редукса. Состав сборки приходит в окно уже без них (`withoutHudParts`), поэтому редукс их не ставит и не считает.
 * Поставленное раньше остаётся у человека: часть видна в Библиотеке, а «Снять сборку» снимает и её (`bundleRemoval`).
 * Модуль без зависимостей: его читают разбор каталога и Главная.
 */
const HUD_COLOUR = "hudcolor";

export const isHudColour = (mod) =>
  Boolean(mod) &&
  [
    mod.catalogSlot,
    mod.slot,
    mod.domain?.anatomy?.slot,
    mod.domain?.anatomy?.kind,
    mod.domain?.shared?.kind,
  ].includes(HUD_COLOUR);

/** Каталог, в составе сборок которого нет цветов интерфейса. Убирать нечего — тот же массив, что пришёл. */
export function withoutHudParts(mods = []) {
  const hud = new Set(mods.filter(isHudColour).map((mod) => mod.id));
  const holds = (mod) =>
    Array.isArray(mod.includedModIds) &&
    mod.includedModIds.some((id) => hud.has(id));
  if (!hud.size || !mods.some(holds)) return mods;
  return mods.map((mod) =>
    holds(mod)
      ? {
          ...mod,
          includedModIds: mod.includedModIds.filter((id) => !hud.has(id)),
        }
      : mod,
  );
}
