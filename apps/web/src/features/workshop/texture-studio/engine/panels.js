// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const PANEL_LIMIT = closedPart;
export const PANEL_METRES = closedPart;
export const panelAt = closedPart;
export const panelCount = closedPart;
export const panelLayout = closedPart;
export const snapToPanels = closedPart;
export const wallCanvasSize = closedPart;
