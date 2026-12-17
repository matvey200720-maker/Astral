import { useState } from "react";

/*
 * Отметки в прочитанном коде («Новая сборка» → «По коду», 31.10.2026): как у модов
 * библиотеки (`use-new-build-picks.js`), хранится то, что снято. Другой код — другие отметки.
 *
 * В сборку уходит отмеченное (`pickedIds`). Запись кода, которой нет в каталоге (мод сняли, в
 * старой сборке лежала установка мастерской), раньше роняла весь код отказом «нет релиза».
 * Каталог едет или недоступен (`pending`) — мод остаётся: снять его человек не мог, а выбросить
 * значило бы прочитать код в пустую сборку. В облаке мод без опубликованного релиза не отмечается:
 * сохранить такой сервер не может, как и в «Из установленного» (`newBuildModIds`).
 */
const EMPTY = new Set();

export function useCodePicks({ importCode, importMods, blockOf, cloud = false }) {
  /*
   * Снятое помнится вместе с кодом, к которому оно относится: другой код — пустой набор сразу в том же кадре. Раньше набор сбрасывал эффект после
   * отрисовки (16.12.2026): короткий код с сервера приходит полным позже, список уже на экране, и щелчок по флажку до сброса стирался им —
   * снятый мод уходил в сборку (шаткий тест «другой игрок вставляет адрес»).
   */
  const [state, setState] = useState(() => ({ code: importCode, unticked: new Set() }));
  const unticked = state.code === importCode ? state.unticked : EMPTY;
  const setUnticked = (update) =>
    setState((current) => {
      const base = current.code === importCode ? current.unticked : EMPTY;
      return { code: importCode, unticked: typeof update === "function" ? update(base) : update };
    });
  const tickable = importMods.filter(
    (mod) => !mod.pending && !mod.missing && !blockOf(mod.id) && (!cloud || mod.releaseId),
  );
  const enabledIds = new Set(tickable.map((mod) => mod.id).filter((id) => !unticked.has(id)));
  return {
    selection: {
      enabledIds,
      onToggle: (id) =>
        setUnticked((current) => {
          const next = new Set(current);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        }),
      onSetAll: (on) => setUnticked(new Set(on ? [] : tickable.map((mod) => mod.id))),
    },
    pickedIds: importMods
      .filter((mod) => enabledIds.has(mod.id) || mod.pending)
      .map((mod) => mod.id),
  };
}
