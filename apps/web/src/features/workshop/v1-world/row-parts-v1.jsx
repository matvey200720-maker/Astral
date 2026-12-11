/*
 * Части строк нового вида мастерской «Вариант 1» для редакторов мира (завод, ангар, маппинг, здания, арена, интерьеры;
 * только альфа, `workshopV1Enabled()`). Замечания владельца к альфе 154 (п. 3, 9 и 14):
 *
 * - `V1HelpRow` — строка, у которой «?» раздела стоит в шапке строки, а не отдельной пустой строкой над телом. Теперь это
 *   умеет сама `V1Row` (каркас v1-core: подсказки разделов тела встают одним «?» у заголовка) — здесь переходник на неё.
 *   Сверх того тело включает `SectionHelpToRow`: и раздел с заголовком отдаёт «?» строке, у него остаётся только заголовок.
 * - `V1EyeField` — часть раскрытой строки, которую можно скрыть, с глазом у заголовка — переходник на `V1Part` каркаса
 *   (`note` — пояснение под частью, у `V1Part` это `hint`).
 * - `v1ItemAction`, `useInstalledProject` — строка-вещь (п. 14): `action` строки каркаса — «Установить» / «Снять» / «Отменить»
 *   и плашка «установлено» / «в плане» / «снимется» по записи последнего «Применить».
 */
import { useMemo } from "react";
import { V1Part, V1Row } from "../../../components/ui/v1/index.js";
import { SectionHelpToRow } from "../section-help.jsx";

/** Строка V1 с «?» в шапке — та же `V1Row`: подсказки разделов тела, и с заголовком тоже, встают одним «?» у её заголовка. */
export function V1HelpRow({ children, ...props }) {
  return (
    <V1Row {...props}>
      {children == null || children === false ? (
        children
      ) : (
        <SectionHelpToRow.Provider value>{children}</SectionHelpToRow.Provider>
      )}
    </V1Row>
  );
}

/** Часть с глазом у заголовка: `label`, `visible` / `onVisibleChange(next)`, `note` — пояснение под частью, `children` — настройки. */
export function V1EyeField({ note = null, ...rest }) {
  return <V1Part hint={note} {...rest} />;
}

/**
 * Что стоит в игре по записи последнего «Применить» (`record.installedState`): работа, прочитанная `read(state)`, или `null`,
 * если редактор ещё не ставил ничего. `read` — функция модуля (стабильная), чтобы ответ не пересчитывался на каждый рендер.
 */
export function useInstalledProject(record, read) {
  const state =
    typeof record?.installedState === "string" ? record.installedState : "";
  return useMemo(() => {
    if (!state) return null;
    try {
      return read(state);
    } catch {
      return null;
    }
  }, [state, read]);
}

/**
 * Строка-вещь (слово владельца 10.12, альфа 154, п. 14) — `action` строки каркаса (`V1Row action`): «Установить» / «Снять» по
 * тому, что стоит в игре (`installed`, запись последнего «Применить»), вещь в плане — «Отменить» и плашка «в плане» / «снимется».
 * `wanted` — есть ли вещь в работе; `onChange(next)` правит работу, ставит и снимает «Применить».
 */
export function v1ItemAction({ installed, wanted, onChange }) {
  const has = Boolean(installed);
  const want = Boolean(wanted);
  return {
    state:
      has === want
        ? has
          ? "installed"
          : "available"
        : want
          ? "plan-install"
          : "plan-remove",
    onInstall: () => onChange(true),
    onRemove: () => onChange(false),
    onCancel: () => onChange(has),
  };
}
