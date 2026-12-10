// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const bundleRoot = closedPart;
export const qaFilesHandler = closedPart;
export const qaPackGrant = closedPart;
export const qaPackPublicKey = closedPart;
export const qaPacks = closedPart;
