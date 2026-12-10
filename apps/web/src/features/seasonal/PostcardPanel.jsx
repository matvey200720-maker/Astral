import Button from "../../components/ui/Button.jsx";
import Dialog from "../../components/ui/Dialog.jsx";
import { useTr } from "../../locales/ui.js";
import PrizeMods, { PrizeActions, usePrizeInstall } from "./PrizeMods.jsx";
import { prizeText } from "./prize-mods.js";
import { useCardCopy } from "./postcard-shared.js";
import { Check, Clock, GiftIcon } from "./season-icons.jsx";
import Snow from "./Snow.jsx";

// Вид «панель» открытки дня (ТЗ 19.11.2026, раздел 0): плотный лист «Тихой ночи» с заданием, кнопкой туда, где оно делается,
// и строкой «до конца дня осталось…» по Москве. Состояния: задание ждёт, задание выполнено → «Забрать подарок», забрано
// (плитки вариантов ганпака и ряд «Забрать в каталог» / «Поставить в игру»), день прошёл. Слова задания — с сервера на шести
// языках; подписи открытки и состояний — словарь окна.
export default function PostcardPanel({
  door,
  today,
  claiming,
  failed,
  language,
  onClaim,
  onGo,
  onClose,
}) {
  const tr = useTr();
  const { task, prize } = door;
  const copy = useCardCopy({ door, today });
  const { status, place, Where, held } = copy;
  const install = usePrizeInstall(prize, language);

  return (
    <Dialog
      open
      size="md"
      showClose={false}
      className={`xmas-card is-${status}`}
      ariaLabel={`${tr("Открытка")} · ${copy.date}`}
      onClose={onClose}
    >
      <div className="xmas-card-body">
        <Snow />
        <header className="xmas-card-head">
          <span className="xmas-card-date">
            <GiftIcon size={16} />
            {tr("Открытка")} · {copy.date}
          </span>
          <span className={`xmas-card-chip is-${status}`}>
            {status === "claimed" || status === "ready" ? (
              <Check size={12} width={2.2} />
            ) : null}
            {copy.chip}
          </span>
        </header>

        <section className="xmas-card-task">
          <span className="xmas-card-glyph" aria-hidden="true">
            <Where size={26} />
          </span>
          <div className="xmas-card-copy">
            <b>{prizeText(task.text, language)}</b>
            <small>{copy.path}</small>
          </div>
          {copy.count && <span className="xmas-card-count">{copy.count}</span>}
          {task.done && (
            <span className="xmas-card-done" aria-hidden="true">
              <Check size={16} width={2.2} />
            </span>
          )}
        </section>

        {status === "waiting" && (
          <>
            <Button
              variant="secondary"
              icon={<Where size={18} />}
              onClick={() => onGo(place)}
            >
              {copy.open}
            </Button>
            <p className="xmas-card-hint">
              {tr("Выполните задание — и подарок можно будет забрать.")}
            </p>
          </>
        )}

        {status === "ready" && (
          <>
            <div className="xmas-prize">
              <b>{prizeText(prize?.title, language)}</b>
              <span>{prizeText(prize?.note, language)}</span>
            </div>
            {failed && (
              <p className="xmas-reveal-error" role="alert">
                {failed}
              </p>
            )}
            <Button
              variant="primary"
              icon={<GiftIcon size={18} />}
              onClick={onClaim}
              disabled={claiming}
            >
              {tr("Забрать подарок")}
            </Button>
          </>
        )}

        {status === "claimed" &&
          (held ? (
            <>
              <div className="xmas-prize is-flat">
                <b>{prizeText(prize?.title, language)}</b>
                <span>{prizeText(prize?.note, language)}</span>
              </div>
              <PrizeMods state={install} language={language} />
            </>
          ) : (
            <div className="xmas-prize">
              <b>{prizeText(prize?.title, language)}</b>
              <span>{prizeText(prize?.note, language)}</span>
            </div>
          ))}

        {status === "missed" && (
          <p className="xmas-card-hint">
            {tr("День прошёл — подарок сгорел в 00:00 МСК")}
          </p>
        )}

        <footer className="xmas-card-foot">
          {copy.time ? (
            <span className="xmas-card-time">
              <Clock size={14} />
              {copy.time}
            </span>
          ) : (
            <span />
          )}
          {held ? (
            <PrizeActions state={install} onClose={onClose} />
          ) : (
            <Button variant="ghost" onClick={onClose}>
              {tr("Закрыть")}
            </Button>
          )}
        </footer>
      </div>
    </Dialog>
  );
}
