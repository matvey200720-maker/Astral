// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const CatalogV2Error = closedPart;
export const CatalogV2Transient = closedPart;
export const CatalogV2Unavailable = closedPart;
export const catalogV2FromPages = closedPart;
export const catalogV2Limits = closedPart;
export const domainClip = closedPart;
export const domainLoop = closedPart;
export const fetchCatalogV2 = closedPart;
export const normalizeMediaOrigin = closedPart;
export const parseCatalogV2Page = closedPart;
export const validCatalogOrigin = closedPart;
export const validCatalogRisk = closedPart;
