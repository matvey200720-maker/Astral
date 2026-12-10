import { useState } from "react";
import Button from "../../ui/Button.jsx";

/*
 * «Режим включён и вторая папка есть» (жалоба 28.11.2026: человек не понял, что
 * делать). Рядом с оранжевой строкой — два выхода, оба существующие действия
 * вкладки: «Оставить режим» удаляет вторую папку тем же вызовом и с тем же
 * подтверждением, что «Удалить» в блоке «Вторые папки этой игры»; «Оставить
 * вторую папку» выключает режим тем же действием, что ползунок.
 */
export default function RockstarBothChoice({
  text,
  delivery,
  disabled,
  onKeepMode,
  onKeepCopy,
}) {
  const [armed, setArmed] = useState(false);
  return (
    <span className="settings-both-choice" data-setting="both-choice">
      {armed ? (
        <>
          <small role="note">{delivery.copyDeleteNote}</small>
          <Button size="sm" onClick={() => setArmed(false)}>
            {delivery.copyCancel}
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={disabled}
            onClick={() => {
              setArmed(false);
              onKeepMode();
            }}
          >
            {delivery.copyDeleteConfirm}
          </Button>
        </>
      ) : (
        <>
          <Button size="sm" disabled={disabled} onClick={() => setArmed(true)}>
            {text.bothKeepMode}
          </Button>
          <Button size="sm" disabled={disabled} onClick={onKeepCopy}>
            {text.bothKeepCopy}
          </Button>
        </>
      )}
    </span>
  );
}
