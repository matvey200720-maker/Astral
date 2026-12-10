// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const HALL_CEILING = closedPart;
export const HALL_FLOOR = closedPart;
export const HALL_PASSES = closedPart;
export const hallDaylight = closedPart;
export const hallExposure = closedPart;
export const hallTarget = closedPart;
export const meanLuminance = closedPart;
