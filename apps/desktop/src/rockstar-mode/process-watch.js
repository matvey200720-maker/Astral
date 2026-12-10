// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const EARLY_TRIGGER_NAMES = closedPart;
export const GAME_PROCESS_NAMES = closedPart;
export const WATCH_INTERVAL_MS = closedPart;
export const createProcessWatcher = closedPart;
export const isEarlyTrigger = closedPart;
export const isLauncherStub = closedPart;
export const watchNamesFor = closedPart;
