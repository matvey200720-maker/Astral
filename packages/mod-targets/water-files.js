// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const WATER_ENTRY_FILES = closedPart;
export const incompleteWaterSet = closedPart;
export const isWaterFile = closedPart;
export const isWaterFogTile = closedPart;
