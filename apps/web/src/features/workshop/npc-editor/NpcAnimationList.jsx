import { memo, useState } from "react";
import TextField from "../../../components/ui/TextField.jsx";
import { tr, useTr } from "../../../locales/ui.js";

/*
 * Список анимаций, которые можно поставить вместо стоячей анимации NPC (13.12.2026): строка на словарь игры. Названия анимаций —
 * данные из файлов игры (английские, технические), не словарь окна; рядом игровое имя словаря, чтобы найти ту же анимацию в игре.
 */

const Row = memo(function Row({ item, active, onPick }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      className={`npc-row${active ? " is-on" : ""}`}
      title={`${item.name} · ${item.dictionary.replace(/\.ycd$/, "")}`}
      onClick={() => onPick(item.dictionary)}
    >
      <span className="npc-row-name">{item.name}</span>
      <small>{item.dictionary.replace(/\.ycd$/, "")}</small>
    </button>
  );
});

export default function NpcAnimationList({ sources, value, onPick }) {
  useTr();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = sources.filter(
    (item) =>
      !needle ||
      item.dictionary.includes(needle) ||
      item.name.toLowerCase().includes(needle),
  );
  return (
    <section className="npc-list" aria-label={tr("Анимации вместо стоячей")}>
      <TextField
        className="npc-search"
        value={query}
        onChange={(next) =>
          setQuery(
            typeof next === "string" ? next : (next?.target?.value ?? ""),
          )
        }
        placeholder={tr("Найти анимацию")}
        aria-label={tr("Найти анимацию")}
      />
      <div
        className="npc-scroll"
        role="listbox"
        aria-label={tr("Анимации игры для этого NPC")}
        data-scroll-own=""
      >
        {shown.length === 0 && (
          <p className="npc-empty">{tr("Такой анимации нет в списке")}</p>
        )}
        {shown.map((item) => (
          <Row
            key={item.dictionary}
            item={item}
            active={item.dictionary === value}
            onPick={onPick}
          />
        ))}
      </div>
    </section>
  );
}
