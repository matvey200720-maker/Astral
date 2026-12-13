import { memo, useState } from "react";
import TextField from "../../../components/ui/TextField.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { donorName } from "./npc-look.js";

/*
 * Список моделей, которые можно поставить вместо NPC (13.12.2026): легкий — строка на модель, без картинок. Игровое имя модели
 * (`s_m_y_clown_01`) — данные из файлов игры, не словарь; у известных рядом русская подпись.
 */

const Row = memo(function Row({ id, active, onPick }) {
  const name = donorName(id);
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      className={`npc-row${active ? " is-on" : ""}`}
      onClick={() => onPick(id)}
    >
      <span className="npc-row-name">{name ? tr(name) : id}</span>
      {name ? <small>{id}</small> : null}
    </button>
  );
});

export default function NpcDonorList({ donors, value, onPick }) {
  useTr();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = donors.filter(
    (id) =>
      !needle ||
      id.includes(needle) ||
      tr(donorName(id) || id)
        .toLowerCase()
        .includes(needle),
  );
  return (
    <section className="npc-list" aria-label={tr("Модели вместо NPC")}>
      <TextField
        className="npc-search"
        value={query}
        onChange={(next) =>
          setQuery(
            typeof next === "string" ? next : (next?.target?.value ?? ""),
          )
        }
        placeholder={tr("Найти модель")}
        aria-label={tr("Найти модель")}
      />
      <div
        className="npc-scroll"
        role="listbox"
        aria-label={tr("Модели игры того же пола")}
        data-scroll-own=""
      >
        {shown.length === 0 && (
          <p className="npc-empty">{tr("Такой модели нет в списке")}</p>
        )}
        {shown.map((id) => (
          <Row key={id} id={id} active={id === value} onPick={onPick} />
        ))}
      </div>
    </section>
  );
}
