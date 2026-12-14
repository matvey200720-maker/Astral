// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const OPTIMIZATION_HOME = closedPart;
export const OPTIMIZATION_PAGES = closedPart;
export const OPTIMIZATION_PLACE_IDS = closedPart;
export const isOptimizationPlace = closedPart;
export const optimizationCatalogLink = closedPart;
export const optimizationPageOf = closedPart;
export const optimizationPlaceLabel = closedPart;
