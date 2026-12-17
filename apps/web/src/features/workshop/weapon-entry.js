import { lastWeaponSlot } from "./last-weapon-slot.js";

/*
 * Запрос мастерской оружия для входа «этот ствол» (15.12.2026, аудит текстур): плитка ствола на полке, карточка установленного скина и карандаш её строки в
 * библиотеке вели на экран «Ганпак» (`pack/WeaponWorkshop.jsx` открывает его, пока нет `model`), а выбранный ствол там даже не подсвечивался. Теперь у входа с известным
 * стволом стоит `view: "gun"` — мастерская открывается сразу на студии этого ствола, как «Редактировать» со страницы мода (`features/catalog/mod-editor.js`); значок «Ганпак»
 * в колонке по-прежнему ведёт на экран пака.
 *
 * Ствола нет (карточка скина без известного слота, «Открыть в мастерской оружия» на карточке пака) — вход прежний: последний ствол и сам экран «Ганпак». Вход «Оружие» из мастерской
 * (`openWeaponStudio` в `CatalogPages.jsx`) этим не пользуется: он открывает именно пак.
 */
export function weaponStudioQuery({
  weaponSlot = "",
  isKnown = null,
  catalog = [],
} = {}) {
  if (weaponSlot)
    return { slotId: weaponSlot, section: "gunpacks", view: "gun", catalog };
  return { slotId: lastWeaponSlot(isKnown), section: "gunpacks", catalog };
}
