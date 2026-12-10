// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const GRAPHICS_ENTRY = closedPart;
export const SKY_CONDITIONAL_FILES = closedPart;
export const SKY_EXTRA_FILES = closedPart;
export const SKY_FILES = closedPart;
export const TIMECYCLE_FILES = closedPart;
export const TIMECYCLE_MODIFIER_FILES = closedPart;
export const WEATHER_FILES = closedPart;
export const WEATHER_TIMECYCLE_FILES = closedPart;
export const graphicsIsSky = closedPart;
export const isTimecycleFile = closedPart;
