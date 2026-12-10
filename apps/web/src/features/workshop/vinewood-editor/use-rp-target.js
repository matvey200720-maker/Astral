/*
 * Играют ли на GTA 5 RP: тот же разбор «Где играю», что в настройках (`rp-place-words.js`). Выбор меняют в настройках, поэтому
 * перечитывается при каждом входе в инструмент и при возврате в окно. Вне приложения — нет.
 */

import { useEffect, useState } from "react";
import { getRpPlace } from "../../../api.js";
import { rpPlaceWords } from "../../../components/desktop/settings/rp-place-words.js";

export function useRpTarget() {
  const [rp, setRp] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const view = await getRpPlace().catch(() => null);
      if (alive)
        setRp(
          Boolean(view?.available) && rpPlaceWords({ view }).shown === "rp",
        );
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      window.removeEventListener("focus", load);
    };
  }, []);
  return rp;
}
