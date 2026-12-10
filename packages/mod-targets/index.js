// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const createLegacyMinimapSpec = closedPart;
export const getLegacyModTarget = closedPart;
export const legacyBackendReadiness = closedPart;
export const legacyDeliveryDomains = closedPart;
export const legacyModTargets = closedPart;
export const listLegacyModTargets = closedPart;
