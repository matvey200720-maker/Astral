/*
 * Двухпозиционный переключатель.
 *
 * Скин `.ui-switch` живёт в дизайн-системе (packages/astral-design/ui.css), а
 * разметку под него три мастерских выписывали руками — одну и ту же кнопку с
 * role="switch" и одним <i/> внутри. Копий было три, и расходиться им никто не
 * мешал: в одной уже не было aria-label, в другой — обработчика с клавиатуры.
 * Здесь она одна.
 */
export default function Switch({
  checked,
  onChange,
  label,
  className = "",
  disabled = false,
  blocked = false,
  onBlocked,
  describedBy,
}) {
  /* `blocked` — закрыт по причине, которую человеку надо показать (21.12.2026): кнопка не `disabled`, иначе нажатие пропадает молча.
   * Она видна как закрытая (`aria-disabled`), по нажатию зовёт `onBlocked` — экран показывает причину, — и достаётся клавишей Tab. */
  return (
    <button
      type="button"
      className={`ui-switch${checked ? " is-on" : ""}${className ? ` ${className}` : ""}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy || undefined}
      aria-disabled={blocked ? "true" : undefined}
      disabled={disabled}
      onClick={() => (blocked ? onBlocked?.() : onChange(!checked))}
    >
      <i />
    </button>
  );
}
