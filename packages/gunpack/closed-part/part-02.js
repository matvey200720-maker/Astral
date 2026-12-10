// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const EMPTY_MODEL_REASON = closedPart;
export const createGunpackWorker = closedPart;
export default closedPart;
export const emptyModels = closedPart;
export const gunpackWorker = closedPart;
export const ownedPackName = closedPart;
export const packName = closedPart;
export const unnamedPackName = closedPart;
