/*
 * «Не настроил — покажи где» (слово владельца 10.12.2026, альфа 154, п. 13 — правило всех мастерских): обязательный выбор,
 * оставленный пустым, не даёт «Применить» пройти молча. Нажал «Применить» — применение не идёт, а:
 *   1) первая незаполненная строка раскрывается;
 *   2) панель (и вложенные прокрутки) подвозит место к глазам;
 *   3) фокус встаёт на поле;
 *   4) место один раз мягко вспыхивает красным (~600 мс). С `prefers-reduced-motion` — без вспышки, только обводка.
 * Остальные незаполненные помечены обводкой; у места — короткая подпись («Выберите стволы»). Модальных окон нет.
 *
 * Кто объявляет:
 *   • строка — `<V1Row required={{ missing, label }}>`: строка видна всегда, даже свёрнутая, поэтому обязательное объявляет она;
 *   • место внутри строки — `<V1Required missing>` или `<V1Part required={{ missing }}>`: туда фокус, обводка и подпись;
 *   • поле вне строки — тот же `V1Required`, он объявляет себя сам;
 *   • поле на закрытой вкладке редактора (строки её не смонтированы) — `<V1RequiredOffscreen missing reveal>` где угодно внутри
 *     оболочки, всегда смонтированный: `reveal()` открывает вкладку, а «Применить» ищет место заново среди вставших строк.
 * Реестр — у оболочки редактора (`EditorShell`), «Применить» (`EditorActions`) спрашивает его перед нажатием.
 * Модуль без стилей: его берут оболочка и кнопка, а вид (`v1.css`) грузится только с новым видом.
 */
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { tr } from "../../../locales/ui.js";

/** Реестр обязательных выборов редактора (`createV1RequiredRegistry`); без оболочки — `null`, «Применить» не проверяет. */
export const V1RequiredContext = createContext(null);
/* Строка с `required` — местам внутри неё: помечена ли строка и «место есть, подпись — у него». */
const RequiredRowContext = createContext(null);

export const V1_REQUIRED_PULSE_MS = 600;
export const V1_REQUIRED_PULSE_CLASS = "ui-v1-required-pulse";
const FOCUSABLE = [
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "button:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

const calm = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

/* По порядку в документе; то, что на виду, — раньше того, что на закрытой вкладке (`V1RequiredOffscreen`). */
const byDocument = (a, b) => {
  const x = a.node();
  const y = b.node();
  if (!x || !y) return x ? -1 : y ? 1 : 0;
  if (x === y) return 0;
  return x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING
    ? -1
    : 1;
};

/* Одна вспышка: класс снимается сам; повторное «Применить» запускает её заново. */
function pulse(node) {
  if (calm()) return;
  node.classList.remove(V1_REQUIRED_PULSE_CLASS);
  void node.offsetWidth;
  node.classList.add(V1_REQUIRED_PULSE_CLASS);
  setTimeout(
    () => node.classList.remove(V1_REQUIRED_PULSE_CLASS),
    V1_REQUIRED_PULSE_MS + 100,
  );
}

/* Место — отмеченное поле внутри (сначала незаполненное), иначе тело строки, иначе она сама. */
function placeOf(root) {
  return (
    root.querySelector('[data-v1-required="missing"]') ||
    root.querySelector("[data-v1-required]") ||
    root.querySelector(".ui-v1-row-body") ||
    root
  );
}

function revealPlace(root) {
  if (!root) return;
  const place = placeOf(root);
  place.scrollIntoView?.({
    block: "center",
    inline: "nearest",
    behavior: calm() ? "auto" : "smooth",
  });
  const target = place.matches(FOCUSABLE)
    ? place
    : place.querySelector(FOCUSABLE) ||
      root.querySelector(".ui-v1-row-toggle") ||
      null;
  target?.focus?.({ preventScroll: true });
  pulse(place);
}

/**
 * Реестр одного редактора. `stop()` — то, что делает «Применить» перед работой: нет пустых обязательных — `false` (применяем);
 * есть — показывает первое, помечает все и отвечает `true` (применение не идёт).
 */
export function createV1RequiredRegistry() {
  const entries = new Map();
  const missing = () =>
    [...entries.values()].filter((entry) => entry.missing()).sort(byDocument);
  /* Пометить все и раскрыть первое — одним синхронным кадром: строка встаёт раскрытой до того, как к ней поедет панель. */
  const show = (list) =>
    flushSync(() => {
      for (const entry of list) entry.flag();
      list[0].open?.();
    });
  return {
    register(id, entry) {
      entries.set(id, entry);
      return () => {
        if (entries.get(id) === entry) entries.delete(id);
      };
    },
    missing,
    stop() {
      const empty = missing();
      if (!empty.length) return false;
      show(empty);
      if (empty[0].node()) {
        empty[0].reveal();
        return true;
      }
      /* Пустое — на закрытой вкладке: его `open` её открыл, строки встали в реестр (эффекты синхронного кадра уже прошли).
         Показываем первую из них; вкладка без своей строки с `required` — остаётся просто открытой. */
      const shown = missing().filter((entry) => entry.node());
      if (shown.length) {
        show(shown);
        shown[0].reveal();
      }
      return true;
    },
  };
}

/** Реестр на жизнь оболочки редактора. */
export function useV1RequiredRegistry() {
  const [registry] = useState(createV1RequiredRegistry);
  return registry;
}

/*
 * Запись в реестре: `declared` — объявлено ли обязательное, `missing` — пусто ли сейчас, `ref` — узел места,
 * `open()` — раскрыть (у строки). Отвечает, помечено ли место («Применить» уже показал его, а оно всё ещё пустое).
 */
function useRequiredEntry({ declared, missing, ref, open }) {
  const registry = useContext(V1RequiredContext);
  const id = useId();
  const [flagged, setFlagged] = useState(false);
  const latest = useRef({ missing, open });
  useLayoutEffect(() => {
    latest.current = { missing, open };
  });
  useEffect(() => {
    if (!missing) setFlagged(false);
  }, [missing]);
  useEffect(() => {
    if (!registry || !declared) return undefined;
    return registry.register(id, {
      missing: () => Boolean(latest.current.missing),
      node: () => ref.current,
      flag: () => setFlagged(true),
      open: () => latest.current.open?.(),
      reveal: () => revealPlace(ref.current),
    });
  }, [registry, declared, id, ref]);
  return declared && flagged && Boolean(missing);
}

/**
 * Строка с обязательным выбором (`V1Row`): `required` — `{ missing, label }` или ничего. Отвечает `{ flagged, note, provide }`:
 * `flagged` — строка помечена; `note` — подпись нужна под шапкой (места внутри нет или строка свёрнута); `provide(узел)` — обёртка
 * тела для мест внутри.
 */
export function useV1RequiredRow(required, ref, open, reveal) {
  const declared = Boolean(required);
  const flagged = useRequiredEntry({
    declared,
    missing: required?.missing,
    ref,
    open: reveal,
  });
  const [places, setPlaces] = useState(0);
  const claim = useCallback(() => {
    setPlaces((count) => count + 1);
    return () => setPlaces((count) => count - 1);
  }, []);
  const label = required?.label || tr("Нужно выбрать");
  const value = useMemo(
    () => (declared ? { flagged, claim, label } : null),
    [declared, flagged, claim, label],
  );
  return {
    flagged,
    note: flagged && !(open && places > 0),
    label,
    provide: (children) =>
      value
        ? createElement(RequiredRowContext.Provider, { value }, children)
        : children,
  };
}

/**
 * Место обязательного выбора (`V1Required`, `V1Part required`): внутри строки с `required` — помечено вместе с ней и забирает
 * подпись к себе; вне такой строки — объявляет себя в реестре само. Отвечает `{ flagged, label }` (подпись строки, если есть).
 */
export function useV1RequiredPlace(missing, ref) {
  const row = useContext(RequiredRowContext);
  const declared = missing !== undefined && missing !== null;
  const own = useRequiredEntry({
    declared: declared && !row,
    missing,
    ref,
    open: null,
  });
  const claim = row?.claim;
  useEffect(() => (declared && claim ? claim() : undefined), [declared, claim]);
  const flagged = !declared
    ? false
    : row
      ? row.flagged && Boolean(missing)
      : own;
  return { flagged, label: row?.label || tr("Нужно выбрать") };
}

/**
 * Обязательный выбор на вкладке, которой сейчас нет на экране (у редактора с вкладками строки чужой вкладки не смонтированы, и
 * «Применить» с неё прошёл бы молча — находка design-hud 10.12, прицелы). Объявляется на уровне редактора и смонтирован всегда:
 * `missing` — пусто ли, `reveal()` — открыть вкладку, где поле. Само место и подпись — у строки той вкладки (`V1Row required`).
 */
export function useV1RequiredOffscreen({ missing, reveal } = {}) {
  const ref = useRef(null);
  useRequiredEntry({
    declared: missing !== undefined && missing !== null,
    missing,
    ref,
    open: reveal,
  });
}

/** То же компонентом — где угодно внутри оболочки редактора (кадр, панель): `<V1RequiredOffscreen missing reveal />`. */
export function V1RequiredOffscreen(props) {
  useV1RequiredOffscreen(props);
  return null;
}

/**
 * Своя кнопка «Применить» (не `EditorActions`): `const gate = useV1RequiredGate(); onClick={gate(run)}` — с пустым обязательным
 * `run` не зовётся, место показано.
 */
export function useV1RequiredGate() {
  const registry = useContext(V1RequiredContext);
  return useCallback(
    (run) =>
      (...args) =>
        registry?.stop() ? undefined : run?.(...args),
    [registry],
  );
}
