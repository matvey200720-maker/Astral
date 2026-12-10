// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const SERVER_INTERIORS = closedPart;
export const SERVER_INTERIOR_KINDS = closedPart;
export const SERVER_INTERIOR_PROJECTS = closedPart;
export const SERVER_INTERIOR_SECTIONS = closedPart;
export const SERVER_INTERIOR_SECTION_TITLES = closedPart;
export const serverInteriorByKey = closedPart;
