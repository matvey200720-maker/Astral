// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const captureFrameElement = closedPart;
export const captureVideoElement = closedPart;
export const createTabCapture = closedPart;
export const isBlankFrame = closedPart;
export const loadImage = closedPart;
export const normalizeImage = closedPart;
