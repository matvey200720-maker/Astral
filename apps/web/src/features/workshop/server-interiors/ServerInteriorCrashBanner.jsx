/*
 * «Интерьеры серверов»: карточка падения над панелью редактора (28.11.2026, этап 4). Игра вылетела по файлу из нашего интерьера (`Invalid asset` в журнале клиента Majestic):
 * называем интерьер и файл, «Снять из игры» убирает установленные интерьеры серверов (тот же откат, что пункт «Снять из игры» в меню редактора), «Закрыть» прячет карточку.
 * Откуда знаем — разбор падений главного процесса (`server-interiors-crash.js`). В редактор встаёт одной строкой: `<ServerInteriorCrashBanner editor={editor} />` над панелью.
 */
import Button from "../../../components/ui/Button.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { fill } from "../project-interiors-editor/project-interiors-text.js";
import {
  dismissServerInteriorCrash,
  useServerInteriorCrash,
} from "./server-interiors-crash.js";

export default function ServerInteriorCrashBanner({ editor, busy = false }) {
  useTr();
  const card = useServerInteriorCrash();
  if (!card) return null;
  const files = card.files.join(", ");
  const canRemove = Boolean(editor?.installRecord?.record) && !busy;
  return (
    <div
      className="server-interiors-crash"
      role="alert"
      data-crash-modid={card.modId}
    >
      <p className="server-interiors-crash-text">
        {card.interior
          ? fill(
              tr(
                "Игра вылетела: клиент Majestic не принял файл «{0}» из интерьера «{1}», который поставил Astral.",
              ),
              files,
              tr(card.interior),
            )
          : fill(
              tr(
                "Игра вылетела: клиент Majestic не принял файл «{0}», который поставил Astral.",
              ),
              files,
            )}
      </p>
      <div className="server-interiors-crash-actions">
        <Button
          size="sm"
          variant="primary"
          disabled={!canRemove}
          title={tr(
            "Снять интерьеры серверов Astral — в игре всё станет как было, остальное на месте",
          )}
          onClick={() =>
            void editor.rollback({
              onDone: () => dismissServerInteriorCrash(card.id),
            })
          }
        >
          {tr("Снять из игры")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => dismissServerInteriorCrash(card.id)}
        >
          {tr("Закрыть")}
        </Button>
      </div>
    </div>
  );
}
