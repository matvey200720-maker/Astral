import Button from "../../../ui/Button.jsx";
import ReduxLayerActions from "../../../../features/catalog/redux-layer/ReduxLayerActions.jsx";
import { tr } from "../../../../locales/ui.js";
import ComponentPackages from "./ComponentPackages.jsx";
import { PartInstallButton, PartVersions } from "./PartActions.jsx";

/*
 * Остальное, что человек делает с частью, в меню строки панели «Состав» («Изменить», 20.12.2026). Большого окна «Компоненты» у редукса нет (слово владельца: панель справа — хорошо,
 * окно сзади не нужно, оно же вставало позади панели), поэтому всё, что жило только в нём, переехало сюда, в строку той части, о которой речь:
 *  • «Открыть» — страница части (версии, предпросмотр, 3D), у оптимизации — быстрый просмотр, у эффектов автора — их окно (`onOpen` записи);
 *  • «Установить» — поставить только эту часть, без остальной сборки (у компонента из нескольких пакетов — все его пакеты); те же состояния, что у кнопки вида «Компоненты»;
 *  • «Версии» — какую версию части берёт эта сборка (версии автора одной карточки или своя карта вместо неё);
 *  • «Выключить / Включить / Освободить место» — у установленного редукса на новом пути (слой в игре).
 * Галочка строки по-прежнему главное «ставить / не ставить» вместе со сборкой; замена части и правка в мастерской — те же кнопки меню (`ComponentChoiceActions`).
 *
 * Меню строки открывается по нажатию «Изменить», поэтому хуки очереди и слоя работают, только пока оно раскрыто.
 */

/**
 * @param {{ part: object, parts: object, copy: object, name?: string, work?: object|null, packages?: object[], multi?: boolean, versions?: object|null, onOpen?: (() => void)|null, openLabel?: string }} props
 * `copy` — слова вида «Компоненты» (`packContentsCopy`), `name` — имя компонента, когда заголовок записи — слово его вида; `parts` — действия страницы (`view.parts`).
 */
export default function PartRowTools({
  part,
  parts,
  copy,
  name = "",
  work = null,
  packages = null,
  multi = false,
  versions = null,
  onOpen = null,
  openLabel = "",
}) {
  const queued = (parts.queue || []).some(
    (item) => item.id === part.id && item.operation !== "remove",
  );
  return (
    <>
      {onOpen && (
        <Button
          variant="secondary"
          size="sm"
          className="xw-comp-open"
          onClick={onOpen}
        >
          {openLabel || tr("Открыть")}
        </Button>
      )}
      {multi ? (
        <ComponentPackages
          packages={packages}
          parts={parts}
          copy={copy}
          name={name || part.name}
          size="sm"
        />
      ) : (
        <PartInstallButton
          part={part}
          parts={parts}
          copy={copy}
          work={work}
          name={name}
          size="sm"
        />
      )}
      {versions ? <PartVersions versions={versions} size="sm" /> : null}
      {/* Редукс на новом пути (dlc + слой): состояние и действия над ним; у остальных частей молчит. */}
      {!multi && !work && !queued && parts.installed.includes(part.id) ? (
        <ReduxLayerActions modId={part.id} />
      ) : null}
    </>
  );
}
