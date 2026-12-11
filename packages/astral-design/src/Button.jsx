// Единая кнопка Astral для лаунчера и сайта. Чистая функция свойств: без
// подключений, состояния и обращений к окружению, только разметка по входу.

const VARIANTS = ["primary", "secondary", "ghost", "danger", "link"];
const SIZES = ["sm", "md", "lg"];

// Метки состояний; порядок строк задаёт порядок классов на корне.
const STATE_MARKS = [
  ["block", "is-block"],
  ["active", "is-active"],
  ["busy", "is-busy"],
  ["iconOnly", "is-icon-only"],
];

function oneOf(allowed, value, fallback) {
  return allowed.includes(value) ? value : fallback;
}

// Класс вызывающего приводится к строке как есть; пустое отбрасывается.
function composeClassName(variant, size, states, extra) {
  const marks = STATE_MARKS.filter(([state]) => states[state]).map(([, mark]) => mark);
  return ["ui-button", `is-${variant}`, `is-${size}`, ...marks, extra].filter(Boolean).join(" ");
}

// Заливка «идёт работа»: число зажато в 0–100 и пишется без округления
// (NaN остаётся NaN, браузер такую ширину просто отбросит). Хода ещё нет
// (0 %) — по кнопке бежит ровная полоса: «идёт», а не «стоит» (слово
// владельца 10.12.2026: нажал «Установить» — кнопка сама и есть ход).
function progressFill(progress) {
  const share = Math.min(100, Math.max(0, progress));
  if (share === 0) return <i className="ui-button-progress is-sweeping" aria-hidden="true" />;
  return <i className="ui-button-progress" style={{ width: `${share}%` }} aria-hidden="true" />;
}

// Место значка или правой части: истинное уходит в обёртку, остальное
// возвращается как есть (React сам решает, что рисовать).
function framed(className, content) {
  return content && <span className={className}>{content}</span>;
}

function labelBlock(title, note) {
  return (
    <span className="ui-button-label">
      <span>{title}</span>
      {note && <small>{note}</small>}
    </span>
  );
}

export default function Button({
  as: Root = "button",
  variant,
  size,
  icon = null,
  trailing = null,
  caption = null,
  block,
  active,
  progress = null,
  className,
  children,
  type = "button",
  ariaLabel,
  ...rest
}) {
  const busy = typeof progress === "number";
  const states = { block, active, busy, iconOnly: Boolean(icon) && !children };

  // Порядок ключей виден и в разметке, и функциональному `as`: type (только у
  // button), class, прочее как записал вызывающий, aria-label на своём месте.
  const attrs = {
    ...(Root === "button" ? { type } : null),
    className: composeClassName(
      oneOf(VARIANTS, variant, "secondary"),
      oneOf(SIZES, size, "md"),
      states,
      className,
    ),
    ...rest,
    "aria-label": [ariaLabel, rest["aria-label"]].find(Boolean),
  };

  return (
    <Root {...attrs}>
      {busy && progressFill(progress)}
      {framed("ui-button-icon", icon)}
      {(children || caption) && labelBlock(children, caption)}
      {framed("ui-button-trailing", trailing)}
    </Root>
  );
}
