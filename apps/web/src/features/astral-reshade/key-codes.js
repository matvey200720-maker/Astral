/*
 * Клавиши Astral ReShade: `KeyboardEvent.code` → код виртуальной клавиши
 * Windows (тот, что лежит в `settings.json` как `vk`) и имя клавиши для показа.
 *
 * Берётся физическая клавиша (`code`), а не буква раскладки: в файле лежит код
 * Windows, и панель в игре ловит его же. Имена знаков — по американской
 * раскладке (`;` — это `VK_OEM_1`): на другой раскладке на этой клавише другая
 * буква, но код тот же. Esc сюда не входит: в `KeyCapture` он отменяет выбор.
 */

const CODES = new Map();
const LABELS = new Map();

const add = (code, vk, label) => {
  CODES.set(code, vk);
  if (!LABELS.has(vk)) LABELS.set(vk, label);
};

for (let index = 0; index < 26; index += 1) {
  const letter = String.fromCharCode(65 + index);
  add(`Key${letter}`, 65 + index, letter);
}
for (let digit = 0; digit <= 9; digit += 1) {
  add(`Digit${digit}`, 48 + digit, String(digit));
  add(`Numpad${digit}`, 96 + digit, `Num ${digit}`);
}
for (let number = 1; number <= 24; number += 1)
  add(`F${number}`, 111 + number, `F${number}`);

for (const [code, vk, label] of [
  ["Insert", 45, "Insert"],
  ["Delete", 46, "Delete"],
  ["Home", 36, "Home"],
  ["End", 35, "End"],
  ["PageUp", 33, "Page Up"],
  ["PageDown", 34, "Page Down"],
  ["ArrowLeft", 37, "←"],
  ["ArrowUp", 38, "↑"],
  ["ArrowRight", 39, "→"],
  ["ArrowDown", 40, "↓"],
  ["NumpadMultiply", 106, "Num *"],
  ["NumpadAdd", 107, "Num +"],
  ["NumpadSubtract", 109, "Num -"],
  ["NumpadDecimal", 110, "Num ."],
  ["NumpadDivide", 111, "Num /"],
  ["NumLock", 144, "Num Lock"],
  ["Pause", 19, "Pause"],
  ["ScrollLock", 145, "Scroll Lock"],
  ["PrintScreen", 44, "Print Screen"],
  ["CapsLock", 20, "Caps Lock"],
  ["Tab", 9, "Tab"],
  ["Space", 32, "Space"],
  ["Enter", 13, "Enter"],
  ["NumpadEnter", 13, "Enter"],
  ["Semicolon", 186, ";"],
  ["Equal", 187, "="],
  ["Comma", 188, ","],
  ["Minus", 189, "-"],
  ["Period", 190, "."],
  ["Slash", 191, "/"],
  ["Backquote", 192, "`"],
  ["BracketLeft", 219, "["],
  ["Backslash", 220, "\\"],
  ["BracketRight", 221, "]"],
  ["Quote", 222, "'"],
])
  add(code, vk, label);

/** Модификаторы: сами по себе не клавиша, ждут основную. */
export const MODIFIER_CODES = Object.freeze([
  "ControlLeft",
  "ControlRight",
  "ShiftLeft",
  "ShiftRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
]);

/** Код виртуальной клавиши Windows по `event.code` или `null`. */
export const vkOfCode = (code) => CODES.get(code) ?? null;

/** Все клавиши таблицы: `[{ code, vk, label }]` (для проверки и подсказок). */
export const keyCodeTable = () =>
  [...CODES].map(([code, vk]) => ({ code, vk, label: LABELS.get(vk) }));

/** Клавиша из события: `{ vk, ctrl, shift, alt }` или `null` (клавиши нет в таблице). */
export function keyFromEvent(event) {
  const vk = vkOfCode(event?.code);
  if (vk === null) return null;
  return {
    vk,
    ctrl: Boolean(event.ctrlKey),
    shift: Boolean(event.shiftKey),
    alt: Boolean(event.altKey),
  };
}

/** Имя клавиши по коду Windows: «F5», «Insert»; код вне таблицы — «#200». */
export const keyName = (vk) => LABELS.get(vk) ?? `#${vk}`;

/** Клавиша целиком, как её видит человек: «Ctrl + Shift + F5». */
export function keyText(key) {
  if (!key) return "";
  return [
    key.ctrl ? "Ctrl" : "",
    key.shift ? "Shift" : "",
    key.alt ? "Alt" : "",
    keyName(key.vk),
  ]
    .filter(Boolean)
    .join(" + ");
}
