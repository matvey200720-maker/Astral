/*
 * «?» нового вида мастерской (слово владельца 10.12.2026, альфа 154, п. 9; кадр «Свои модели»: сверху раскрытой части пустая
 * строка только под «?»). Под одну иконку строку не выделяем: «?» стоит в той же строке, что действие («Своя модель ?»), или у
 * заголовка строки слоя. Наведение — подсказка целиком (`title`); нажатие или Enter — те же слова под строкой; Esc закрывает.
 *
 * Подсказки разделов внутри раскрытой строки (`SectionHeading`, `ListGroup`, `ItemsPanel` без своего заголовка) строка забирает
 * сама: тело `V1Row` отдаёт им свой приёмник (`PanelHelpContext`, как шапка панели у каркаса), и их «?» встаёт к заголовку строки,
 * а отдельная строка с одним «?» не рисуется. Своя подсказка строки — свойство `help` у `V1Row` / `V1Part`.
 */
import { useId, useMemo, useState } from "react";
import { tr, useTr } from "../../../locales/ui.js";
import Button from "../Button.jsx";
import { Question } from "../icons.jsx";
import "./v1.css";

const cx = (...parts) => parts.filter(Boolean).join(" ");
const NO_HELP = new Map();

/** Абзацы подсказки: строка, список строк или ничего; переносы строк — отдельные абзацы, пустые и повторы отброшены. */
export function v1HelpLines(help) {
  const lines = []
    .concat(help ?? [])
    .flatMap((text) => (typeof text === "string" ? text.split("\n") : []))
    .map((line) => line.trim())
    .filter(Boolean);
  return [...new Set(lines)];
}

/**
 * Приёмник подсказок тела строки: своя подсказка (`own`) первой, за ней — разделов из тела, в порядке записи.
 * Ответ: `{ lines, api }`; `api` — значение для `PanelHelpContext` (`register(id, lines)`, `unregister(id)`).
 */
export function useV1HelpSink(own) {
  const [byId, setById] = useState(NO_HELP);
  const api = useMemo(
    () => ({
      register: (id, lines) => setById((map) => new Map(map).set(id, lines)),
      unregister: (id) =>
        setById((map) => {
          if (!map.has(id)) return map;
          const rest = new Map(map);
          rest.delete(id);
          return rest;
        }),
    }),
    [],
  );
  const ownKey = v1HelpLines(own).join("\n");
  const lines = useMemo(
    () => v1HelpLines([ownKey, ...[...byId.values()].flat()]),
    [ownKey, byId],
  );
  return { lines, api };
}

/**
 * «?» с подсказкой.
 * - `text` — строка или список строк (уже переведённых, как `title` строки); `lines` — готовые абзацы вместо `text`.
 * - Без `open` слова раскрываются пузырём у самого «?» (кнопка в строке действия). С `open` / `onOpenChange` / `noteId` слова рисует
 *   хозяин (`V1Row` — под заголовком строки, в потоке).
 */
export function V1Help({
  text,
  lines: given,
  open: givenOpen,
  onOpenChange,
  noteId: givenNoteId,
  className = "",
}) {
  useTr();
  const ownNoteId = useId();
  const [ownOpen, setOwnOpen] = useState(false);
  const lines = given ?? v1HelpLines(text);
  if (lines.length === 0) return null;
  const controlled = givenOpen !== undefined;
  const open = controlled ? givenOpen : ownOpen;
  const noteId = givenNoteId ?? ownNoteId;
  const set = (next) => {
    if (!controlled) setOwnOpen(next);
    onOpenChange?.(next);
  };
  const label = tr("Подсказка");
  return (
    <span className={cx("ui-v1-help", open && "is-open", className)}>
      <Button
        variant="ghost"
        size="sm"
        className="ui-v1-help-button"
        icon={<Question aria-hidden="true" />}
        ariaLabel={label}
        title={lines.join(" ")}
        aria-expanded={open}
        aria-controls={open ? noteId : undefined}
        onClick={(event) => {
          event.stopPropagation();
          set(!open);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !open) return;
          event.stopPropagation();
          set(false);
        }}
      />
      {!controlled && open ? (
        <span className="ui-v1-help-note is-bubble" id={noteId} role="note">
          {lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      ) : null}
    </span>
  );
}

/** Слова раскрытого «?» строки — под её заголовком, в потоке (не пузырём: список прокручивается и пузырь резался бы краем). */
export function V1HelpNote({ id, lines, className = "" }) {
  if (!lines?.length) return null;
  return (
    <div className={cx("ui-v1-help-note", className)} id={id} role="note">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
