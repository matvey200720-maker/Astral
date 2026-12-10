/*
 * Вопрос перед «Снять из игры» у интерьеров серверов: набор в игре один на все проекты, и откат снимает все поставленные интерьеры, а не только открытый.
 * `ask` — `rollbackAsk` общего редактора перекраски: `{ title, text, confirm, cancel }`.
 */

import Button from "../../../components/ui/Button.jsx";
import Dialog from "../../../components/ui/Dialog.jsx";
import { Trash } from "../../../components/ui/icons.jsx";
import { tr, useTr } from "../../../locales/ui.js";

export default function ServerRollbackDialog({ ask }) {
  useTr();
  return (
    <Dialog
      role="alertdialog"
      size="sm"
      title={ask.title}
      closeLabel={tr("Закрыть")}
      onClose={ask.cancel}
      actions={
        <>
          <Button autoFocus variant="secondary" onClick={ask.cancel}>
            {tr("Отмена")}
          </Button>
          <Button variant="danger" icon={<Trash />} onClick={ask.confirm}>
            {tr("Снять из игры")}
          </Button>
        </>
      }
    >
      <p>{ask.text}</p>
    </Dialog>
  );
}
