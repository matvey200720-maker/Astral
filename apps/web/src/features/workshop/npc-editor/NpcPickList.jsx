import { memo, useState } from "react";
import TextField from "../../../components/ui/TextField.jsx";
import { useTr } from "../../../locales/ui.js";

/*
 * Список с поиском внутри строки слоя (13.12.2026): «Какой NPC» (все педы игры, 17.12.2026) и «Модель игры» (чем заменить
 * NPC). Лёгкий — строка на пункт, без картинок: имя на языке окна слева, игровой id (`s_m_y_cop_01`) справа. Строки вне
 * экрана браузер не рисует (`content-visibility`), поэтому пятьсот строк не тормозят.
 */

const Row = memo(function Row({ id, label, active, onPick }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      className={`npc-row${active ? " is-on" : ""}`}
      onClick={() => onPick(id)}
    >
      <span className="npc-row-name">{label || id}</span>
      {label ? <small>{id}</small> : null}
    </button>
  );
});

/**
 * @param {{ items: Array<{ id: string, label: string }>, value: string, onPick: (id: string) => void,
 *   searchLabel: string, listLabel: string, emptyLabel: string, regionLabel: string }} props
 */
export default function NpcPickList({
  items,
  value,
  onPick,
  searchLabel,
  listLabel,
  emptyLabel,
  regionLabel,
}) {
  useTr();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? items.filter(
        (item) =>
          item.id.includes(needle) ||
          String(item.label || "")
            .toLowerCase()
            .includes(needle),
      )
    : items;
  return (
    <section className="npc-list" aria-label={regionLabel}>
      <TextField
        className="npc-search"
        value={query}
        onChange={(next) =>
          setQuery(
            typeof next === "string" ? next : (next?.target?.value ?? ""),
          )
        }
        placeholder={searchLabel}
        aria-label={searchLabel}
      />
      <div
        className="npc-scroll"
        role="listbox"
        aria-label={listLabel}
        data-scroll-own=""
      >
        {shown.length === 0 && <p className="npc-empty">{emptyLabel}</p>}
        {shown.map((item) => (
          <Row
            key={item.id}
            id={item.id}
            label={item.label}
            active={item.id === value}
            onPick={onPick}
          />
        ))}
      </div>
    </section>
  );
}
