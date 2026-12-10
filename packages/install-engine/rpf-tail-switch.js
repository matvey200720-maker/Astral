// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const CARRIER_TARGETS = closedPart;
export const RPF_TAIL_ENV = closedPart;
export const TAIL_CARRIERS = closedPart;
export const isTailCarrier = closedPart;
export const rpfTailEnabled = closedPart;
export const tailCarriersOfState = closedPart;
