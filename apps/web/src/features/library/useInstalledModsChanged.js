import { useEffect, useRef } from "react";
import { INSTALLED_MODS_CHANGED_EVENT } from "./install-records-event.js";

/** Оболочка перечитывает профиль установок, когда работа мастерской сняла мод каталога (`supersede.js`). */
export function useInstalledModsChanged(onChange) {
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    const reread = () => void latest.current?.();
    window.addEventListener(INSTALLED_MODS_CHANGED_EVENT, reread);
    return () =>
      window.removeEventListener(INSTALLED_MODS_CHANGED_EVENT, reread);
  }, []);
}
