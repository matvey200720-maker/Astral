import {
  Activity,
  cloneElement,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";

/*
 * Полка мастерской остаётся под открытым редактором (09.12.2026, «плавность переходов»).
 *
 * Раньше открытый редактор занимал страницу вместо полки, и выход «Назад в мастерскую» собирал полку заново: ~1070 компонентов, узлы,
 * стиль новых узлов и раскладка очереди плиток — худший кадр выхода 49 мс без зимы и 69 мс с зимой (замер в окне Electron, 144 Гц).
 * Теперь полка, с которой открыли редактор, остаётся смонтированной и спрятанной, как страницы оболочки в `KeptPage.jsx`: `Activity`
 * снимает её эффекты (прокрутку, наблюдателей, таймеры), узлы и состояние остаются; выход показывает то же дерево.
 *
 * Прячет метка `data-kept-shelf` на корне полки (`desktop.css`, рядом с `[data-kept]`): `content-visibility: hidden` и нулевой размер.
 * Не `display: none` — под ним браузер теряет вычисленный стиль всех узлов, и показ пересчитывал бы их заново; поэтому строку
 * `display: none !important`, которую ставит `Activity`, снимаем сразу после скрытия (как `stripHiddenDisplay` в `KeptPage.jsx`).
 * Метку и `aria-hidden` ставит слоевой эффект прямо на узел, а не свойствами элемента: свойства спрятанного поддерева React
 * применяет отдельным поздним проходом, а `display: none` — сразу, и между ними полка теряла бы стиль. Узел корня даёт его же
 * ссылка (у полки — `setWorkshopRoot`), обёрнутая своей: на скрытии React её обнуляет, поэтому помним последний узел.
 * Обёртки вокруг полки нет: листы держатся за прямого потомка `.desktop-content` (`> .catalog-v3`, движение входа `> * > header`).
 *
 * Скрытой полке отдаётся тот элемент, что был на экране перед открытием редактора: React не заходит в спрятанное поддерево,
 * пока оно скрыто, а при показе приходят свежие свойства. Движение входа полки при показе не повторяется — как у спрятанной полки
 * в `KeptPage` (`replay: false`); движение даёт сам уход редактора и рейки.
 *
 * Держим только полку, показанную прямо перед редактором: если между ними страница показывала другое («Мои работы», карточку
 * работы), снимок забывается — под редактором ничего не монтируется заново.
 */

function setRef(ref, node) {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

function KeptShelf({ active, children }) {
  const nodeRef = useRef(null);
  const outerRef = useRef(null);
  outerRef.current = children.props.ref;
  const ref = useCallback((node) => {
    if (node) nodeRef.current = node;
    setRef(outerRef.current, node);
  }, []);
  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (!node) return;
    if (active) {
      node.removeAttribute("data-kept-shelf");
      node.removeAttribute("aria-hidden");
      return;
    }
    node.setAttribute("data-kept-shelf", "");
    node.setAttribute("aria-hidden", "true");
    const style = node.style;
    if (
      style.display === "none" &&
      style.getPropertyPriority("display") === "important"
    )
      style.removeProperty("display");
  }, [active]);
  /* Тот же элемент, пока снимок тот же: под редактором полке приходит её последний элемент, и у спрятанного поддерева нет правок —
     иначе React применил бы их поздним проходом и снова поставил бы `display: none`. */
  const element = useMemo(
    () => cloneElement(children, { ref }),
    [children, ref],
  );
  return <Activity mode={active ? "visible" : "hidden"}>{element}</Activity>;
}

/**
 * Для страницы с редактором и полкой: `over(полка)` — полка на экране (запоминается), `under(редактор)` — редактор,
 * а под ним спрятанная полка, если страница показывала её прямо перед ним. Оба отдают одно и то же строение
 * (`[редактор | null, полка | null]`), чтобы React узнал полку на том же месте и не собирал её заново.
 */
export function useKeptShelf() {
  const memory = useRef({ shelf: null, used: true });
  const kept = memory.current;
  /* Прошлая отрисовка страницы не была ни полкой, ни редактором: снимок полки устарел. */
  if (!kept.used) kept.shelf = null;
  kept.used = false;
  return {
    over(shelf) {
      kept.used = true;
      kept.shelf = shelf;
      return (
        <>
          {null}
          <KeptShelf active>{shelf}</KeptShelf>
        </>
      );
    },
    under(editor) {
      kept.used = true;
      return (
        <>
          {editor}
          {kept.shelf ? (
            <KeptShelf active={false}>{kept.shelf}</KeptShelf>
          ) : null}
        </>
      );
    },
  };
}
