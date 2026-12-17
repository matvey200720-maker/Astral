import { useMemo } from "react";
import { variantOf } from "../../closed-part/part-15.js";
import { variantLabelText, variantSiblings } from "../../catalog-utils.js";
import {
  rememberVariant,
  useRememberedVariant,
} from "../catalog/card-variant.js";

/*
 * Варианты карты витрины (решение команды 06.12.2026). Место недели — одна карта, а цвета того же пака — её варианты: моды
 * одной группы каталога (`domain.variant.group`). Сервер открывает месту все варианты и кладёт их в каталог окна
 * (`/app/weekly/mods`), в состоянии недели — только карта места. Карта показывает тот вариант, что человек выбрал (выбор общий
 * с каталогом и страницей мода, `card-variant.js`), иначе стоящий, иначе саму карту места.
 */

/** Выбранный вариант карты места: `shown` — что показать и открыть, `variants` — вся группа по порядку переключателя. */
export function useWeeklyVariant(card, allMods, installed) {
  const group = variantOf(card)?.group || "";
  const wanted = useRememberedVariant(group);
  const variants = useMemo(
    () => (card ? variantSiblings(card, allMods) : []),
    [card, allMods],
  );
  const shown =
    variants.find((variant) => variant.id === wanted) ||
    variants.find((variant) => installed.includes(variant.id)) ||
    card ||
    null;
  return { group, variants, shown };
}

/** Подпись варианта на языке окна: слова через « · » переводятся по частям; без подписи — имя мода. */
export const weeklyVariantLabel = (mod) =>
  variantLabelText(variantOf(mod)?.label) || mod?.name || "";

/** Соседний вариант по кругу: delta −1 — предыдущий, +1 — следующий; выбор запоминается на группу. */
export function stepWeeklyVariant({ group, variants, shown }, delta) {
  if (!group || variants.length < 2) return;
  const index = Math.max(
    0,
    variants.findIndex((variant) => variant.id === shown?.id),
  );
  const next = variants[(index + delta + variants.length) % variants.length];
  rememberVariant(group, next.id);
}
