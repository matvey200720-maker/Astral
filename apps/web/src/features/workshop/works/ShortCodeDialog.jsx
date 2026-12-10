import { useState } from "react";
import Button from "../../../components/ui/Button.jsx";
import Dialog from "../../../components/ui/Dialog.jsx";
import { Check } from "../../../components/ui/icons.jsx";
import { tr, useTr } from "../../../locales/ui.js";

/*
 * «Скопировано»: короткий код крупно (владелец, 09.12.2026: «вставлять хоть в описание TikTok»).
 *
 * Показывается после «⋯ → Скопировать код» у работы и у сборки, когда в буфер легла короткая запись
 * `ASTRAL-XXXXXXXXXX`. Полный код (сервер недоступен, нет входа) сюда не попадает: он на сотни знаков, его
 * показывает прежняя заметка с причиной. Код выделяется одним щелчком — буфер могли перебить, и взять его
 * отсюда руками проще, чем копировать работу заново.
 *
 * `note` — то, что к коду нужно сказать (картинки, которые не поедут).
 */
export default function ShortCodeDialog({ code, note = "", onClose }) {
  useTr();
  return (
    <Dialog
      className="short-code-dialog"
      size="sm"
      title={
        <span className="short-code-title">
          <i className="short-code-tick" aria-hidden="true">
            <Check weight="bold" />
          </i>
          {tr("Скопировано")}
        </span>
      }
      titleId="short-code-title"
      closeLabel={tr("Закрыть")}
      onClose={onClose}
      actions={
        <Button variant="primary" autoFocus onClick={onClose}>
          {tr("Готово")}
        </Button>
      }
    >
      <div className="short-code-value" data-short-code="">
        {code}
      </div>
      <p className="work-dialog-note">
        {tr(
          "Код уже в буфере обмена: отправьте его другу или вставьте в описание видео.",
        )}
      </p>
      {note ? <p className="work-dialog-note">{note}</p> : null}
    </Dialog>
  );
}

/** Окно «Скопировано» одним вызовом: `show(code, note)` открывает, `dialog` кладётся в разметку экрана. */
export function useShortCodeDialog() {
  const [shown, setShown] = useState(null);
  return {
    open: Boolean(shown),
    show: (code, note = "") => setShown({ code, note }),
    dialog: shown ? (
      <ShortCodeDialog
        code={shown.code}
        note={shown.note}
        onClose={() => setShown(null)}
      />
    ) : null,
  };
}
