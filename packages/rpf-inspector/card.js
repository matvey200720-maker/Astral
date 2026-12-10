// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const CATALOG_PLACEMENT = closedPart;
export const CATALOG_SHELF = closedPart;
export const gunpackComposition = closedPart;
export const reduxLabel = closedPart;
export const suggestCard = closedPart;
export const suggestPackageId = closedPart;
export const suggestWeaponCard = closedPart;
