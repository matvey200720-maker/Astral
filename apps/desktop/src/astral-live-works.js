// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const LIVE_WORKS_TIMEOUT_MS = closedPart;
export const MAX_WORK_SOURCES = closedPart;
export const createLiveWorksTool = closedPart;
export const livePlaces = closedPart;
export const liveWorkSources = closedPart;
export const nativeWorkSources = closedPart;
export const readLiveWorks = closedPart;
export const readLiveWorksFor = closedPart;
export const refreshLiveWorks = closedPart;
export const removeLiveWorks = closedPart;
export const worksStamp = closedPart;
