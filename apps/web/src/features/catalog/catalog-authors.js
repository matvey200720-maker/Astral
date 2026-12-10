// Закрытая часть Astral: этого модуля нет в открытом репозитории. Заглушка с теми же именами экспортов —
// без логики, каждый вызов отказывает.
const closedPart = () => {
  throw new Error("закрытая часть: её нет в открытом репозитории");
};
export const DEFAULT_AUTHOR = closedPart;
export const authorCatalog = closedPart;
export const authorKey = closedPart;
export const authorPageOf = closedPart;
export const isAuthorPage = closedPart;
export const isAuthorUnknown = closedPart;
export const isDefaultAuthor = closedPart;
export const isPlaceholderAuthor = closedPart;
export const modAuthor = closedPart;
export const modAuthors = closedPart;
export const modCredits = closedPart;
