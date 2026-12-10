// Зимние значки приложения (владелец 25.11: «чтобы ты мог на ярлык изменить именно вот этими аватарками… с фоном, без фона»).
// Какие из них умеет ставить приложение, оно сообщает само (`getAppIcon().winter`): на базе без них ряда в окне нет. Выбор
// ходит между окном и приложением строкой id (`<art>` и `<art>-clear`): прежняя база незнакомый id читает как штатный. Картинки образцов — `public/assets/app-icons/`, их и файлы приложения
// собирает `scripts/xmas-app-icons.mjs`.

// Подписи — в месте отрисовки через `tr` (на уровне модуля язык ещё не выбран). Порядок: пряник первым.
export const WINTER_ICONS = Object.freeze(
  [
    ["xmas-gingerbread", "Пряник"],
    ["xmas-wreath", "Венок"],
    ["xmas-snowcap", "Снежная шапка"],
    ["xmas-frost", "Морозная ночь"],
    ["xmas-lights", "Звезда в огнях"],
    ["xmas-globe", "Снежный шар"],
    // пейзаж: без неба это обрезок, поэтому только с фоном
    ["xmas-forest", "Лесная ночь", true],
    ["xmas-gift", "Подарок"],
  ].map(([id, name, plateOnly = false]) =>
    Object.freeze({ id, name, plateOnly }),
  ),
);

export const winterIconSrc = (id, clear = false) =>
  `/assets/app-icons/${id}${clear ? "-clear" : ""}.png`;

const CLEAR_TAIL = "-clear";

/** Id зимнего значка, как его понимает приложение. */
export const winterIconId = ({ art, transparent }) =>
  `${art}${transparent ? CLEAR_TAIL : ""}`;

/**
 * Зимний значок из ответа приложения или из выбора: строка id, `{ id }` или `{ art, transparent }` → `{ art, transparent }`;
 * иначе `null` — значит, звезда.
 */
export function winterLookOf(value) {
  let art = value?.art;
  let transparent = value?.transparent === true;
  const id = typeof value === "string" ? value : !art && value?.id;
  if (typeof id === "string") {
    transparent = id.endsWith(CLEAR_TAIL);
    art = transparent ? id.slice(0, -CLEAR_TAIL.length) : id;
  }
  const icon = WINTER_ICONS.find((one) => one.id === art);
  return icon && !(transparent && icon.plateOnly)
    ? Object.freeze({ art, transparent })
    : null;
}

/** Есть ли у зимнего значка только вид с фоном. */
export const isPlateOnly = (art) =>
  WINTER_ICONS.some((icon) => icon.id === art && icon.plateOnly);
