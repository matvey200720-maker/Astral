// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const GUN_GROUPS = closedPart;
export const PAINTING = closedPart;
export default closedPart;
export const gunTools = closedPart;
export const packTool = closedPart;
export const thumbnailIdentity = closedPart;
