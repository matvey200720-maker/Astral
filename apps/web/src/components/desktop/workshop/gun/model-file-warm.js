// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const catalogModelUrl = closedPart;
export const createHoverWarm = closedPart;
export const forgetWarmedModels = closedPart;
export const warmModelFile = closedPart;
