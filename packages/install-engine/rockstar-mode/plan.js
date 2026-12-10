// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const DEFAULT_METHOD = closedPart;
export const MODE_METHODS = closedPart;
export const MODE_METHOD_IDS = closedPart;
export const RGL_RETURN_PAUSE_MAX_MS = closedPart;
export const VISIBLE_METHOD_IDS = closedPart;
export const isManual = closedPart;
export const methodPlan = closedPart;
export const needsAgent = closedPart;
export const normalizeMethod = closedPart;
export const returnPauseMs = closedPart;
