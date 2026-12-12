/*
 * Список слоёв нового вида мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026).
 *
 * Строки (`V1Row`) раскрываются вниз на месте: настройки слоя — прямо под его строкой, открыта одна строка за раз. Сверху списка —
 * «Всё сразу» (`V1AllAtOnce`), ниже черта «По отдельности» (`V1Divider`) и группы (`V1Group`). Внизу — `V1ResetBar` или своё.
 *
 * Список своей прокрутки не держит: прокручивает панель каркаса (`EditorShell`). Открытая строка подъезжает к краю панели сама.
 */
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { tr, useTr } from "../../../locales/ui.js";
import Button from "../Button.jsx";
import { ArrowCounterClockwise } from "../icons.jsx";
import "./v1.css";

const cx = (...parts) => parts.filter(Boolean).join(" ");

/* Какая строка открыта: id или null. Без списка вокруг строка решает сама за себя (`V1Row open`). */
export const V1LayersContext = createContext(null);

/**
 * Список слоёв V1.
 * - `open` / `onOpenChange(id | null)` — какая строка раскрыта (управляемо); без `open` — `defaultOpen` и своё состояние.
 * - `title`, `count`, `tools` — шапка «Слои · 22 объекта · [Выделение]»; без `title` шапки нет (её даёт панель каркаса).
 * - `footer` — низ списка, прилипает к низу панели (`V1ResetBar`).
 */
export function V1Layers({
  open,
  defaultOpen = null,
  onOpenChange,
  title = null,
  count = null,
  tools = null,
  footer = null,
  label,
  className = "",
  children,
}) {
  useTr();
  const [own, setOwn] = useState(defaultOpen);
  const controlled = open !== undefined;
  const openId = controlled ? open : own;
  /* `toggle` постоянный: мастерская передаёт `onOpenChange` новым на каждый показ, и новый `toggle` будил бы все строки списка
     через контекст (замер p10 11.12: строки каркаса — впереди отрисовок). Свежие `openId` и `onOpenChange` — из ссылки. */
  const latest = useRef({ openId, controlled, onOpenChange });
  useLayoutEffect(() => {
    latest.current = { openId, controlled, onOpenChange };
  });
  const toggle = useCallback((id) => {
    const now = latest.current;
    const next = now.openId === id ? null : id;
    if (!now.controlled) setOwn(next);
    now.onOpenChange?.(next);
  }, []);
  const value = useMemo(() => ({ openId, toggle }), [openId, toggle]);
  const head = title ? (
    <header className="ui-v1-layers-head">
      <h2 title={typeof title === "string" ? title : undefined}>{title}</h2>
      {count !== null && count !== undefined ? <small>{count}</small> : null}
      {tools ? <span className="ui-v1-layers-tools">{tools}</span> : null}
    </header>
  ) : null;
  return (
    <V1LayersContext.Provider value={value}>
      <section
        className={cx("ui-v1-layers", className)}
        aria-label={label || (typeof title === "string" ? title : tr("Слои"))}
      >
        {head}
        <div className="ui-v1-layers-rows">{children}</div>
        {footer ? <div className="ui-v1-layers-foot">{footer}</div> : null}
      </section>
    </V1LayersContext.Provider>
  );
}

/** Черта с подписью: «По отдельности». `action` — справа, если нужно. */
export function V1Divider({ title, action = null }) {
  useTr();
  const text = title ?? tr("По отдельности");
  return (
    <div
      className="ui-v1-divider"
      role="separator"
      aria-label={typeof text === "string" ? text : undefined}
    >
      <span title={typeof text === "string" ? text : undefined}>{text}</span>
      {action ? <span className="ui-v1-divider-action">{action}</span> : null}
    </div>
  );
}

/** Группа строк с подписью сверху: «Здание», «Полоски», «Надписи и таблички». */
export function V1Group({ title, note = null, children, className = "" }) {
  return (
    <div
      className={cx("ui-v1-group", className)}
      role="group"
      aria-label={typeof title === "string" ? title : undefined}
    >
      {title ? (
        <div className="ui-v1-group-title">
          <span title={typeof title === "string" ? title : undefined}>
            {title}
          </span>
          {note ? <em>{note}</em> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/**
 * Низ списка: «Изменено: N» или «Всё как в игре» и «Вернуть всё».
 * `changed` — сколько слоёв правлено; `onResetAll` — вернуть всё; `idleText` — подпись, когда правок нет.
 */
export function V1ResetBar({ changed = 0, onResetAll, idleText }) {
  useTr();
  const text =
    changed > 0
      ? tr("Изменено: {0}").replace("{0}", String(changed))
      : idleText || tr("Всё как в игре");
  return (
    <div className="ui-v1-reset">
      <span title={text}>{text}</span>
      <Button
        variant="secondary"
        size="sm"
        className="ui-v1-reset-all"
        icon={<ArrowCounterClockwise aria-hidden="true" />}
        onClick={onResetAll}
        disabled={!onResetAll || changed === 0}
        title={tr("Вернуть всё")}
      >
        {tr("Вернуть всё")}
      </Button>
    </div>
  );
}

/**
 * Строка «+ Добавить…» пунктиром в конце списка или группы. Если она раскрывает лоток под собой
 * (и закрывает его повторным щелчком), хозяин передаёт `expanded` — тогда у кнопки `aria-expanded`.
 */
export function V1AddRow({
  label,
  onClick,
  icon = null,
  disabled = false,
  expanded,
}) {
  return (
    <button
      type="button"
      className="ui-v1-add-row"
      aria-expanded={expanded}
      onClick={onClick}
      disabled={disabled}
      title={typeof label === "string" ? label : undefined}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

/** Какая строка открыта в ближайшем списке; без списка — null. */
export const useV1Layers = () => useContext(V1LayersContext);
