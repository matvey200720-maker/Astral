// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const CLOUD_CLIP_MAX_BYTES = closedPart;
export const cloudClipFromEnv = closedPart;
export const createCloudClipHandler = closedPart;
export const reasonOf = closedPart;
export const sniffClip = closedPart;
