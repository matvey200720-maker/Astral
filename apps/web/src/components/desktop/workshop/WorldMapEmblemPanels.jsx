// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const ImagesPanel = closedPart;
export const TextPanel = closedPart;
export const TextPresets = closedPart;
export const emblemFontFamily = closedPart;
