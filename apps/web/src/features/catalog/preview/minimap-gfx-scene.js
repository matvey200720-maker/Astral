// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const PREVIEW_ARMOR = closedPart;
export const PREVIEW_HEALTH = closedPart;
export const openMinimapFilm = closedPart;
export const paintGameMarks = closedPart;
export const paintMinimapFilm = closedPart;
