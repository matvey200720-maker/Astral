// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const createAlphaSampler = closedPart;
export const pickNamedObject = closedPart;
export const pickSurface = closedPart;
export const pickable = closedPart;
export const worldBoxOf = closedPart;
