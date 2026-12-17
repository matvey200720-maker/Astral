// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const COMPOSITE_FORMAT = closedPart;
export const composeArchiveResource = closedPart;
export const composeCountOf = closedPart;
export const ensureArchiveResource = closedPart;
export const ensureManagedDlcListResource = closedPart;
