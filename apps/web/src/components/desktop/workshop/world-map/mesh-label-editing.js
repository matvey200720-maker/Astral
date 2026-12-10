// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const hideMeshLabel = closedPart;
export const meshEditCount = closedPart;
export const meshItemOf = closedPart;
export const meshLabelState = closedPart;
export const meshPickOf = closedPart;
export const meshReplacementOf = closedPart;
export const replaceMeshLabel = closedPart;
export const restoreAllMeshLabels = closedPart;
export const restoreMeshLabel = closedPart;
export const tintMeshLabel = closedPart;
