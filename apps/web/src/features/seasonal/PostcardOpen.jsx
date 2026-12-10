import Button from "../../components/ui/Button.jsx";
import Dialog from "../../components/ui/Dialog.jsx";
import { useTr } from "../../locales/ui.js";
import PostcardArt from "./PostcardArt.jsx";
import PrizeMods, { PrizeActions, usePrizeInstall } from "./PrizeMods.jsx";
import { prizeText } from "./prize-mods.js";
import { useCardCopy } from "./postcard-shared.js";
import { Check, Clock, GiftIcon } from "./season-icons.jsx";
import Snow from "./Snow.jsx";

// Короткое название декабря на языке окна для штемпеля: дек., груд., Dec, Dez, gru, déc. (без точки в конце).
export const monthWord = (language) => {
  try {
    return new Intl.DateTimeFormat(language, {
      month: "short",
      timeZone: "UTC",
    })
      .format(new Date(Date.UTC(2026, 11, 1)))
      .replace(/[.]$/, "");
  } catch {
    return "";
  }
};

// Вид «раскрытая открытка» (владелец 19.11.2026, второй вид рядом с панелью): две половины со сгибом. Слева рисунок места
// задания (а у забранного ганпака — его плитки с настоящими обложками), справа слова задания, куда идти и кнопка; в углу
// штемпель с числом дня. Правая половина раскрывается от сгиба (transform и opacity, длительность гасит выключатель движения
// окна). Состояния, слова и кнопки те же, что у панели.
export default function PostcardOpen({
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
  const stampWord = monthWord(language);

  return (
    <Dialog
      open
      size="lg"
      showClose={false}
      className={`xmas-card is-open is-${status}`}
      ariaLabel={`${tr("Открытка")} · ${copy.date}`}
      onClose={onClose}
    >
      <div className="xmas-open-body">
        <Snow />
        <span className="xmas-stamp" aria-hidden="true">
          <b>{door.day}</b>
          <i>{stampWord}</i>
        </span>
        <div className="xmas-open-sheet">
          <section className="xmas-open-left">
            {held ? (
              <PrizeMods state={install} language={language} />
            ) : (
              <PostcardArt target={task.target} />
            )}
          </section>
          <section className="xmas-open-right">
            <div className="xmas-open-head">
              <span className={`xmas-card-chip is-${status}`}>
                {status === "claimed" || status === "ready" ? (
                  <Check size={12} width={2.2} />
                ) : null}
                {copy.chip}
              </span>
            </div>

            {status === "claimed" ? (
              <>
                <div className="xmas-open-prize is-main">
                  <b>{prizeText(prize?.title, language)}</b>
                  <span>{prizeText(prize?.note, language)}</span>
                </div>
                <p
                  className="xmas-open-done"
                  title={prizeText(task.text, language)}
                >
                  <Check size={12} width={2.2} />
                  <span>{prizeText(task.text, language)}</span>
                </p>
              </>
            ) : (
              <>
                <div className="xmas-open-task">
                  <b>{prizeText(task.text, language)}</b>
                  {copy.count && (
                    <span className="xmas-card-count">{copy.count}</span>
                  )}
                  {task.done && (
                    <span className="xmas-card-done" aria-hidden="true">
                      <Check size={14} width={2.2} />
                    </span>
                  )}
                </div>
                <small className="xmas-open-route">
                  <Where size={14} />
                  {copy.path}
                </small>
              </>
            )}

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
                <div className="xmas-open-prize">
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

            {status === "missed" && (
              <p className="xmas-card-hint">
                {tr("День прошёл — подарок сгорел в 00:00 МСК")}
              </p>
            )}
          </section>
        </div>

        <footer className="xmas-card-foot is-open">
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
