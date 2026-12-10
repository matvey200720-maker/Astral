import { TARGETS } from "./winter-targets.js";

// Какая запись `winter-targets.js` у этого элемента: первая по списку, чей селектор ему подходит.
//
// Прежде это был `TARGETS.find((target) => element.matches(target.selector))` — до полусотни `matches` на каждый элемент, и слой
// зовёт его по пять раз на карточку при каждой перерисовке (наблюдатель видимости будит её на каждый шаг прокрутки): ~190 мс из
// 4 с рывка каталога с зимой (perf-catalog-ui-0912). Теперь `matches` зовётся только у записей, чей правый компонент селектора
// называет класс элемента, и у записей без класса справа (`> *`, `#id`, `> button`): их единицы. Порядок записей и результат те же,
// проверка `matches` остаётся — индекс лишь отбрасывает записи, которым элемент заведомо не подходит.

// Разбор на части по запятой вне скобок: `.a, .b` и `:not(.x, .y)` — разные вещи.
const splitTop = (text) => {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let at = 0; at < text.length; at += 1) {
    const ch = text[at];
    if (ch === "(" || ch === "[") depth += 1;
    else if (ch === ")" || ch === "]") depth -= 1;
    else if (ch === "," && depth === 0) {
      parts.push(text.slice(start, at));
      start = at + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
};

// Правый составной селектор: после последнего пробела или знака связи вне скобок.
const lastCompound = (part) => {
  let depth = 0;
  let start = 0;
  for (let at = 0; at < part.length; at += 1) {
    const ch = part[at];
    if (ch === "(" || ch === "[") depth += 1;
    else if (ch === ")" || ch === "]") depth -= 1;
    else if (
      depth === 0 &&
      (ch === " " || ch === ">" || ch === "+" || ch === "~")
    )
      start = at + 1;
  }
  return part.slice(start);
};

// Всё внутри скобок `(...)` и `[...]` с учётом вложенности, как в `splitTop`: `:not(.y)`, `:is(.x:not(.y), .w)`, `[data-x]`.
// Простая замена `/\([^)]*\)/` обрывалась на первой закрывающей и оставляла `.w` из `:is(.x:not(.y), .w)` обязательным классом.
const withoutGroups = (text) => {
  let depth = 0;
  let out = "";
  for (const ch of text) {
    if (ch === "(" || ch === "[") depth += 1;
    else if (ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
    else if (depth === 0) out += ch;
  }
  return out;
};

// Класс, который правый компонент требует обязательно (не из `:not(...)`, `:is(...)` и не из `[...]`); нет такого — запись всегда кандидат.
export const requiredClass = (compound) =>
  withoutGroups(compound).match(/\.([\w-]+)/)?.[1] ?? null;

const always = new Set();
const byClassSets = new Map();
TARGETS.forEach((target, index) => {
  for (const part of splitTop(target.selector)) {
    const name = requiredClass(lastCompound(part));
    if (!name) {
      always.add(index);
      continue;
    }
    if (!byClassSets.has(name)) byClassSets.set(name, new Set());
    byClassSets.get(name).add(index);
  }
});
// массивы, а не наборы: слой зовёт это на каждый элемент при каждой перерисовке, обход массива дешевле
const ALWAYS = [...always];
const BY_CLASS = new Map(
  [...byClassSets].map(([name, indexes]) => [name, [...indexes]]),
);

export function targetOf(element) {
  let best = TARGETS.length;
  const test = (index) => {
    if (index < best && element.matches(TARGETS[index].selector)) best = index;
  };
  for (const index of ALWAYS) test(index);
  for (const name of element.classList ?? []) {
    const list = BY_CLASS.get(name);
    if (list) for (const index of list) test(index);
  }
  return best === TARGETS.length ? undefined : TARGETS[best];
}
