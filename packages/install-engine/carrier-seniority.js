// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const carrierSubjectToSeniority = closedPart;
export const overlapNameSet = closedPart;
export const seniorityAllows = closedPart;
export const seniorityLosers = closedPart;
