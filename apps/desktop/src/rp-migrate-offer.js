// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const MIGRATE_SECONDS_PER_GB = closedPart;
export const MIGRATE_SPACE_FACTOR = closedPart;
export const MIGRATE_SPACE_RESERVE_BYTES = closedPart;
export const estimateMinutes = closedPart;
export const rpMigrateOffer = closedPart;
export const rpMigrateRun = closedPart;
export const rpMigrateStatus = closedPart;
