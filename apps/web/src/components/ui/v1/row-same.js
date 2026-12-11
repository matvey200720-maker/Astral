/*
 * Строка V1 не перерисовывается, если в ней не поменялось ничего видимого (замер p10 11.12.2026, альфа 155, закрытая сборка:
 * у прострелов на открытие 7,9 тыс. отрисовок, впереди строки каркаса — V1Row, «⋯» и кнопки в них; мастерская пересобирает
 * весь список на каждое своё изменение, и каждая строка рисовалась заново).
 *
 * Как сравниваются пропсы строки (`sameRowProps`):
 * - обработчики строки (`onPick`, `onOpenChange`, `onVisibleChange`) и функции внутри `menu` и `action` — только по наличию.
 *   Строка зовёт их через ссылку на последние пропсы (`V1Row`), поэтому старое замыкание не сработает никогда;
 * - узлы (`title`, `meta`, `thumb`, `tag`, `tools`, …) — по типу, ключу и пропсам; функции внутри узлов — строго по ссылке:
 *   кнопку в `tools` с новым обработчиком строка перерисует;
 * - тело (`children`) у свёрнутой строки не рисуется — у неё сравнивается только, есть ли оно; у раскрытой — по ссылке.
 */
import { isValidElement } from "react";

const HANDLERS = new Set(["onPick", "onOpenChange", "onVisibleChange"]);
const LIVE = new Set(["menu", "action"]);
const SKIP = new Set(["latest", "children"]);
const DEPTH = 6;

const isPlain = (value) =>
  value !== null &&
  typeof value === "object" &&
  Object.getPrototypeOf(value) === Object.prototype;

/** Есть ли у строки тело (раскрывается ли она). */
export const v1HasBody = (children) =>
  children !== undefined && children !== null && children !== false;

/**
 * Одинаковы ли два значения для показа. `live` — функции сравниваются по наличию (данные «⋯» и кнопки-действия: строка зовёт
 * свежие); в узлах React функции всегда сравниваются по ссылке.
 */
export function v1SameValue(a, b, live = false, depth = DEPTH) {
  if (Object.is(a, b)) return true;
  if (typeof a === "function" || typeof b === "function")
    return live && typeof a === "function" && typeof b === "function";
  if (depth <= 0 || !a || !b || typeof a !== "object" || typeof b !== "object")
    return false;
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, at) => v1SameValue(item, b[at], live, depth - 1))
    );
  if (isValidElement(a) || isValidElement(b))
    return (
      isValidElement(a) &&
      isValidElement(b) &&
      a.type === b.type &&
      a.key === b.key &&
      v1SameValue(a.props, b.props, false, depth - 1)
    );
  if (!isPlain(a) || !isPlain(b)) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      v1SameValue(a[key], b[key], live, depth - 1),
  );
}

/** Сравнение для `memo` строки: `true` — рисовать заново не нужно. */
export function sameRowProps(prev, next) {
  if (v1HasBody(prev.children) !== v1HasBody(next.children)) return false;
  const folded = prev.openKnown === false && next.openKnown === false;
  if (!folded && prev.children !== next.children) return false;
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  for (const key of keys) {
    if (SKIP.has(key)) continue;
    if (HANDLERS.has(key)) {
      if (Boolean(prev[key]) !== Boolean(next[key])) return false;
    } else if (!v1SameValue(prev[key], next[key], LIVE.has(key))) return false;
  }
  return true;
}

/**
 * Копия `menu` / `action`, в которой каждая функция зовёт свежую из последних пропсов (`read()` — её родитель там же).
 * Узлы и прочие значения — как есть.
 */
export function v1Live(value, read) {
  if (Array.isArray(value))
    return value.map((item, at) => v1Live(item, () => read()?.[at]));
  if (!isPlain(value) || isValidElement(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      typeof item === "function"
        ? (...args) => read()?.[key]?.(...args)
        : v1Live(item, () => read()?.[key]),
    ]),
  );
}
