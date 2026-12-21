// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const FULL_CHECK_MAX_BYTES = closedPart;
export const PACK_FILE = closedPart;
export const checkPackFile = closedPart;
export const packNameOf = closedPart;
export const scanPackLeftovers = closedPart;
