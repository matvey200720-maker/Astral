// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const PublicCatalog = closedPart;
export const SIZE_LIMITS = closedPart;
export const catalogPlaceOf = closedPart;
export const catalogWarmView = closedPart;
export const publicCatalogPreviewMods = closedPart;
export const sectionFilterKinds = closedPart;
