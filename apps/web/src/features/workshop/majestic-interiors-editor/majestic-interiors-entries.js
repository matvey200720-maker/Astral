// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const DEFAULT_ENTRY = closedPart;
export const changedEntries = closedPart;
export const defaultRoom = closedPart;
export const entryAvailable = closedPart;
export const entryGroups = closedPart;
export const entryOf = closedPart;
export const entrySides = closedPart;
export const entryUnitId = closedPart;
export const registryPacks = closedPart;
export const roomHex = closedPart;
