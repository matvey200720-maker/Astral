import { createContext, useContext } from "react";

// Что слою нужно от окна: перейти к месту задания открытки и поставить мод приза. Оболочка передаёт `onNavigate` и `onInstall`, а
// кнопки открытки и полосы календаря лежат глубоко в порталах и берут действие отсюда.
const Context = createContext({
  installMod: undefined,
  findMod: undefined,
  goTo: () => {},
});

export const SeasonProvider = Context.Provider;
export const useSeasonActions = () => useContext(Context);
