import { useState } from "react";
import { itemsOfCard, pickKeyOf } from "./work-picks.js";

/*
 * Отметки в прочитанном коде («Новая сборка» → «По коду», 31.10.2026): как у модов
 * библиотеки (`use-new-build-picks.js`), хранится то, что снято. Другой код — другие отметки.
 *
 * В сборку уходит отмеченное (`pickedIds`). Запись кода, которой нет в каталоге (мод сняли, в
 * старой сборке лежала установка мастерской), раньше роняла весь код отказом «нет релиза».
 * Каталог едет или недоступен (`pending`) — мод остаётся: снять его человек не мог, а выбросить
 * значило бы прочитать код в пустую сборку. В облаке мод без опубликованного релиза не отмечается:
 * сохранить такой сервер не может, как и в «Из установленного» (`newBuildModIds`).
 *
 * Работы мастерской из кода (17.12.2026) отмечаются так же: снятая работа в «Мои работы» не ввозится и в прочитанную сборку не входит
 * (`pickedWorkCodes`, `build-flows.js`); их ключ — код записи.
 */
const EMPTY = new Set();

export function useCodePicks({ importCode, importMods, importWorks = [], blockOf, cloud = false }) {
  /*
   * Снятое помнится вместе с кодом, к которому оно относится: другой код — пустой набор сразу в том же кадре. Раньше набор сбрасывал эффект после
   * отрисовки (16.12.2026): короткий код с сервера приходит полным позже, список уже на экране, и щелчок по флажку до сброса стирался им —
   * снятый мод уходил в сборку (шаткий тест «другой игрок вставляет адрес»).
   */
  const [state, setState] = useState(() => ({ code: importCode, unticked: new Set(), works: new Set() }));
  const same = state.code === importCode;
  const unticked = same ? state.unticked : EMPTY;
  const unWorks = same ? state.works : EMPTY;
  const change = (field, update) =>
    setState((current) => {
      const fresh = current.code === importCode;
      const base = { unticked: fresh ? current.unticked : EMPTY, works: fresh ? current.works : EMPTY };
      return { ...base, code: importCode, [field]: typeof update === "function" ? update(base[field]) : update };
    });
  const flip = (field) => (id) =>
    change(field, (current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const tickable = importMods.filter(
    (mod) => !mod.pending && !mod.missing && !blockOf(mod.id) && (!cloud || mod.releaseId),
  );
  const enabledIds = new Set(tickable.map((mod) => mod.id).filter((id) => !unticked.has(id)));
  const workKeys = importWorks.map(pickKeyOf);
  const enabledKeys = new Set(workKeys.filter((key) => !unWorks.has(key)));
  return {
    selection: {
      enabledIds,
      onToggle: flip("unticked"),
      onSetAll: (on) => change("unticked", new Set(on ? [] : tickable.map((mod) => mod.id))),
    },
    workSelection: {
      enabledKeys,
      onToggle: flip("works"),
      onSetAll: (on) => change("works", new Set(on ? [] : workKeys)),
    },
    pickedIds: importMods
      .filter((mod) => enabledIds.has(mod.id) || mod.pending)
      .map((mod) => mod.id),
    /* Коды отмеченных работ кода: только они ввозятся в «Мои работы» и остаются в прочитанной сборке; `null` — отмечать нечего, берутся все. */
    pickedWorkCodes: importWorks.length
      ? new Set(importWorks.filter((work) => enabledKeys.has(pickKeyOf(work))).flatMap((work) => itemsOfCard(work).map((part) => part.code)))
      : null,
  };
}
