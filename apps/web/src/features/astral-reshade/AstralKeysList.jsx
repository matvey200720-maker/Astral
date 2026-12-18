/*
 * Список клавиш Astral ReShade: все клавиши схемы настроек, каждую можно
 * назначить заново (`KeyCapture`). Запрет и предупреждение стоят под своей
 * строкой — решает `keyNote`. Клавиша панели — та же, что на самой странице
 * (поле «Клавиша панели»), здесь она только в общем списке.
 */

import { Warning } from "../../components/ui/icons.jsx";
import { tr, useTr } from "../../locales/ui.js";
import KeyCapture from "./KeyCapture.jsx";
import { KEY_ROWS, keyNote } from "./astral-keys.js";

export default function AstralKeysList({ settings, keys, disabled }) {
  useTr();
  return (
    <ul className="astral-body astral-keys" aria-label={tr("Клавиши")}>
      {KEY_ROWS.map(([slot, title, note]) => {
        const problem = keyNote(
          slot,
          settings.keys[slot],
          settings.keys,
          keys.rejected[slot],
        );
        return (
          <li className="astral-keys-item" key={slot} data-slot={slot}>
            <span className="astral-keys-name">
              <b>{tr(title)}</b>
              <small>{tr(note)}</small>
            </span>
            <KeyCapture
              value={settings.keys[slot]}
              label={tr(title)}
              disabled={disabled}
              onChange={(key) => keys.assign(slot, key)}
            />
            {problem ? (
              <p
                className={`astral-keys-note is-${problem.level}`}
                role={problem.level === "error" ? "alert" : undefined}
              >
                <Warning aria-hidden="true" /> {problem.text}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
