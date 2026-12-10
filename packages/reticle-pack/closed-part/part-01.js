// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const RETICLE_ENTRY = closedPart;
export const RETICLE_SHELVES = closedPart;
export const RETICLE_YTD_ENTRY = closedPart;
export const buildReticleDraft = closedPart;
export const reticleDraftId = closedPart;
export const sha256Hex = closedPart;
