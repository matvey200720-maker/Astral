/*
 * Рисовалка залитых значков левого меню каталога (набор владельца 15.12.2026: «в меню, 20 px, без плашки»). Значок — рисунок на сетке 24
 * из двух слоёв, `back` и `front`, слитых в один силуэт цвета строки (currentColor). Слой рисуется маской: белое видно, чёрное вырезано,
 * поэтому вырез (глаза черепа, окна здания, зазор между солнцем и облаком) остаётся дырой на любом фоне — в покое, под курсором и у
 * выбранного пункта.
 *
 * Белая масса рисуется с обводкой того же цвета (`<W>`), обводка округляет углы — отсюда мягкие «смайликовые» края. Все числа в рисунках
 * (`menu-glyph-specs.jsx`) — до обводки: готовый край на 0,8 дальше нарисованного.
 */
import { useId } from "react";

const SIZE = 24;

/* Белая масса с обводкой: заливка и край одного цвета, углы скруглены. */
export const W = ({ r = 1.6, children }) => (
  <g fill="#fff" stroke="#fff" strokeWidth={r} strokeLinejoin="round">
    {children}
  </g>
);

/* Вырез: чёрное по белому. */
export const K = ({ r = 0, children }) => (
  <g fill="#000" stroke="#000" strokeWidth={r} strokeLinejoin="round">
    {children}
  </g>
);

/* Белая линия с круглыми концами: ножки букв, лучи, обочины. */
export const WL = ({ w = 2.4, children }) => (
  <g
    fill="none"
    stroke="#fff"
    strokeWidth={w}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </g>
);

/* Вырезанная линия: щели между зубами, окна-чёрточки, ветки в кроне. */
export const KL = ({ w = 1.6, children }) => (
  <g
    fill="none"
    stroke="#000"
    strokeWidth={w}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </g>
);

/** Залитый значок: оба слоя рисунка одной маской, цвет — от текста строки, для скринридера скрыт. */
export function MassIcon({ spec, ...rest }) {
  const id = `menu-glyph-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      width="1em"
      height="1em"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <mask
        id={id}
        maskUnits="userSpaceOnUse"
        x="0"
        y="0"
        width={SIZE}
        height={SIZE}
      >
        <rect width={SIZE} height={SIZE} fill="#000" />
        {spec.back}
        {spec.front}
      </mask>
      <rect
        width={SIZE}
        height={SIZE}
        fill="currentColor"
        mask={`url(#${id})`}
      />
    </svg>
  );
}

/** Набор: `id пункта меню → компонент значка` из таблицы рисунков. */
export const massSet = (specs) =>
  Object.freeze(
    Object.fromEntries(
      Object.entries(specs).map(([id, spec]) => {
        const Icon = (props) => <MassIcon spec={spec} {...props} />;
        Icon.displayName = `MenuGlyph(${id})`;
        return [id, Icon];
      }),
    ),
  );
