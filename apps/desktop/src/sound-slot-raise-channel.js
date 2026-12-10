// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const SLOT_RAISE_CHANNELS = closedPart;
export const SLOT_RAISE_CHANNEL_ENV = closedPart;
export const applySoundSlotRaiseDefault = closedPart;
