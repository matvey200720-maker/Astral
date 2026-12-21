// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const PACK_LEFTOVERS_LOG_SOURCE = closedPart;
export const createPackLeftovers = closedPart;
export const foldersOf = closedPart;
export const jobInWorker = closedPart;
export const publicView = closedPart;
export const storeGameOf = closedPart;
