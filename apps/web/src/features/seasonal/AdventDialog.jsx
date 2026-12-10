import { useEffect, useState } from "react";
import { loginAccount } from "../../api.js";
import Button from "../../components/ui/Button.jsx";
import Dialog from "../../components/ui/Dialog.jsx";
import { useTr, useUiLanguage } from "../../locales/ui.js";
import { pluralWord } from "../../plural.js";
import {
  claimedCount,
  claimToday,
  closeCalendar,
  getAdvent,
  loadAdvent,
  useAdvent,
  useAdventPolling,
} from "./advent-store.js";
import Garland from "./Garland.jsx";
import Postcard from "./Postcard.jsx";
import PrizeMods, { PrizeActions, usePrizeInstall } from "./PrizeMods.jsx";
import { prizeMods, prizeText } from "./prize-mods.js";
import { resendToday } from "./season-events.js";
import { useSeasonActions } from "./season-context.js";
import {
  Check,
  Chevron,
  Clock,
  Dash,
  GiftIcon,
  Lock,
  Sparkle,
} from "./season-icons.jsx";
import Snow from "./Snow.jsx";
import SnowDrift from "./SnowDrift.jsx";

// Календарь на общем Dialog: сетка 8×4 (дни 1–30, тридцать первый занимает две клетки и держит ёлку), дверцы четырёх видов,
// подсказка внизу и окно подарка. Состояния дверец и призы приходят от сервера; здесь только показ и нажатия.
const dateOf = (tr, day) => tr("{0} декабря").replace("{0}", day);

function Bow() {
  return (
    <svg className="xmas-bow" viewBox="0 0 42 24" aria-hidden="true">
      <path
        className="loop"
        d="M21 14 C 13 1, 1 3, 5 12 C 8 17, 16 16, 21 14 Z"
      />
      <path
        className="loop"
        d="M21 14 C 29 1, 41 3, 37 12 C 34 17, 26 16, 21 14 Z"
      />
      <path
        className="inner"
        d="M21 14 C 15 6, 9 7, 10 11 C 12 14, 17 14, 21 14 Z"
      />
      <path
        className="inner"
        d="M21 14 C 27 6, 33 7, 32 11 C 30 14, 25 14, 21 14 Z"
      />
      <path className="tail" d="M19 16 L 14 23" />
      <path className="tail" d="M23 16 L 28 23" />
      <circle className="knot" cx="21" cy="14" r="4" />
    </svg>
  );
}

function GiftBox() {
  return (
    <svg
      className="xmas-box"
      viewBox="0 0 140 124"
      width="168"
      height="149"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="xmas-box-glow" cx="50%" cy="45%" r="50%">
          <stop offset="0%" stopColor="var(--xmas-acc)" stopOpacity=".55" />
          <stop offset="100%" stopColor="var(--xmas-acc)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="70" cy="46" rx="64" ry="40" fill="url(#xmas-box-glow)" />
      {[
        "M70 30 V 12",
        "M52 34 L 42 20",
        "M88 34 L 98 20",
        "M38 44 L 24 38",
        "M102 44 L 116 38",
      ].map((d, index) => (
        <path
          className="xmas-ray"
          d={d}
          style={{ animationDelay: `${[0, -0.6, -1.2, -1.8, -0.3][index]}s` }}
          key={d}
        />
      ))}
      <ellipse cx="70" cy="116" rx="48" ry="5" fill="rgba(0,0,0,.45)" />
      <rect
        x="26"
        y="58"
        width="88"
        height="54"
        rx="5"
        fill="var(--xmas-hat)"
      />
      <rect
        x="84"
        y="58"
        width="30"
        height="54"
        rx="5"
        fill="var(--xmas-hat-dark)"
        opacity=".45"
      />
      <rect x="63" y="58" width="14" height="54" fill="var(--xmas-acc)" />
      <g className="xmas-lid">
        <rect
          x="20"
          y="42"
          width="100"
          height="18"
          rx="5"
          fill="var(--xmas-hat)"
        />
        <rect
          x="20"
          y="54"
          width="100"
          height="6"
          rx="3"
          fill="var(--xmas-hat-dark)"
          opacity=".5"
        />
        <rect x="63" y="42" width="14" height="18" fill="var(--xmas-acc)" />
        <path
          d="M70 42 C 60 26, 44 28, 50 38 C 54 43, 64 43, 70 42 Z"
          fill="var(--xmas-acc)"
        />
        <path
          d="M70 42 C 80 26, 96 28, 90 38 C 86 43, 76 43, 70 42 Z"
          fill="var(--xmas-acc)"
        />
        <circle cx="70" cy="41" r="5" fill="var(--xmas-acc)" />
      </g>
    </svg>
  );
}

function Door({ day, tr, onPress }) {
  const { state } = day;
  const final = day.day === 31;
  const label = {
    claimed: [<Check size={13} width={2} key="i" />, tr("Забрано")],
    missed: [<Dash size={13} width={2} key="i" />, tr("Пропущен")],
    today: [
      <GiftIcon size={16} key="g" />,
      day.task?.done ? tr("Забрать") : tr("Открыть"),
      <Chevron size={13} width={2} key="c" />,
    ],
    future: [
      <Lock size={12} width={1.8} key="i" />,
      tr("{0} дек").replace("{0}", day.day),
    ],
  }[state];
  const status = {
    claimed: "Забрано",
    missed: "Пропущен",
    today: day.task?.done ? "Забрать" : "Открыть",
    future: "Скоро",
  }[state];
  return (
    <button
      type="button"
      className={`xmas-door is-${state}${final ? " is-final" : ""}`}
      aria-label={`${dateOf(tr, day.day)}, ${tr(status)}`}
      onClick={() => onPress(day)}
    >
      {state === "today" && (
        <>
          <span className="xmas-rib" />
          <Bow />
        </>
      )}
      <span className="xmas-door-main">
        <span className="xmas-door-num">{day.day}</span>
        <span className="xmas-door-foot">
          {final && (
            <span className="xmas-door-title">{tr("Новогодний подарок")}</span>
          )}
          <span className="xmas-door-label">
            {label[0]}
            {label[1]}
            {label[2]}
          </span>
        </span>
      </span>
    </button>
  );
}

function Reveal({ day, door, claiming, failed, onClaim, onLater }) {
  const tr = useTr();
  const language = useUiLanguage();
  const prize = door?.prize;
  // Забранный приз-ганпак: вместо коробки — его варианты и ряд «Забрать в каталог» / «Поставить в игру».
  const held = door?.state === "claimed" && prizeMods(prize).length > 0;
  const size = held ? "md" : "sm";
  const install = usePrizeInstall(prize, language);
  return (
    <Dialog
      open
      size={size}
      showClose={false}
      className={`xmas-reveal${held ? " is-held" : ""}`}
      ariaLabel={tr("Подарок {0} декабря").replace("{0}", day)}
      onClose={onLater}
    >
      <div className="xmas-reveal-body">
        <Snow />
        {!held && <GiftBox />}
        <span className="xmas-reveal-kicker">
          {tr("Подарок {0} декабря").replace("{0}", day)}
        </span>
        <div className="xmas-prize">
          <b>{prizeText(prize?.title, language)}</b>
          <span>{prizeText(prize?.note, language)}</span>
        </div>
        {held && <PrizeMods state={install} language={language} />}
        {failed && <p className="xmas-reveal-error">{failed}</p>}
        {held ? (
          <PrizeActions state={install} onClose={onLater} />
        ) : (
          <>
            <div className="xmas-reveal-actions">
              <Button
                variant="primary"
                icon={<GiftIcon size={18} />}
                onClick={onClaim}
                disabled={claiming}
              >
                {tr("Забрать")}
              </Button>
              <Button variant="ghost" onClick={onLater}>
                {tr("Позже")}
              </Button>
            </div>
            <small>{tr("Выдаёт сервер, один раз на аккаунт")}</small>
          </>
        )}
      </div>
    </Dialog>
  );
}

// Вместо сетки: нет входа, нет связи или ответ ещё идёт.
function Message({ kind, tr }) {
  const [busy, setBusy] = useState(false);
  const signIn = async () => {
    setBusy(true);
    try {
      await loginAccount();
      await loadAdvent({ signedIn: true, force: true });
    } catch {
      /* вход не удался или его отменили — приглашение остаётся на месте */
    }
    setBusy(false);
  };
  if (kind === "loading")
    return (
      <div className="xmas-message">
        <span className="xmas-spinner">
          <Sparkle size={34} width={1.3} />
        </span>
        <p>{tr("Готовим подарок…")}</p>
      </div>
    );
  const signedout = kind === "signedout";
  return (
    <div className="xmas-message">
      <GiftIcon size={44} />
      <b>{signedout ? tr("Войдите в Astral") : tr("Нет связи с облаком")}</b>
      <p>
        {signedout
          ? tr("Подарки забирают в приложении, после входа в аккаунт.")
          : tr("Календарь откроется, когда связь появится.")}
      </p>
      <Button
        variant="primary"
        disabled={busy}
        onClick={signedout ? signIn : () => loadAdvent({ force: true })}
      >
        {signedout ? tr("Войти в аккаунт") : tr("Попробовать снова")}
      </Button>
    </div>
  );
}

export default function AdventDialog() {
  const tr = useTr();
  const language = useUiLanguage();
  const advent = useAdvent();
  const [note, setNote] = useState("");
  const [reveal, setReveal] = useState(0);
  const [failed, setFailed] = useState("");
  const { data, status } = advent;
  const today = data?.today ?? null;
  const claimed = claimedCount(data);
  const left = today === null ? null : 31 - today;

  const { goTo } = useSeasonActions();
  const opened = reveal > 0 && data ? data.days[reveal - 1] : null;
  // Сервер отдаёт задания: открывается открытка дня (забранного и пропущенного тоже); прежний ответ — прежние окна.
  const card = Boolean(opened?.task);
  // День 31: зачёт ставит бот Discord, окно узнаёт о нём от сервера — опрашивает, пока открытка ждёт.
  useAdventPolling(
    card &&
      opened.state === "today" &&
      !opened.task.done &&
      opened.task.accept.some((pair) => pair.type === "discord_greeting"),
  );
  // Открытка сегодняшнего дня открыта: сегодняшние установки из журнала досылаются ещё раз (сделано до открытия — тоже считается).
  useEffect(() => {
    if (card && opened.state === "today" && !opened.task.done) resendToday();
  }, [card, opened?.state, opened?.task?.done]);

  const press = (door) => {
    const date = dateOf(tr, door.day);
    if (door.task && door.state !== "future") {
      setFailed("");
      setNote("");
      setReveal(door.day);
    } else if (door.state === "today") {
      setFailed("");
      setNote("");
      setReveal(door.day);
    } else if (door.state === "claimed" && prizeMods(door.prize).length) {
      // Приз-ганпак можно открыть снова и поставить другую расцветку.
      setFailed("");
      setNote("");
      setReveal(door.day);
    } else if (door.state === "claimed")
      setNote(tr("Подарок {0} декабря уже забран").replace("{0}", door.day));
    else if (door.state === "missed")
      setNote(
        tr("{0} пропущен — подарок сгорел в 00:00 МСК").replace("{0}", date),
      );
    else if (door.day === 31)
      setNote(tr("Главный подарок откроется 31 декабря"));
    else setNote(tr("Откроется {0} в 00:00 МСК").replace("{0}", date));
  };

  const claim = async () => {
    const verdict = await claimToday();
    if (verdict === "pending") {
      setNote(tr("Сначала выполните задание — подарок откроется после него"));
      return undefined;
    }
    if (verdict === "claimed" && card) {
      // Открытка остаётся и становится «забранной»: плитки приза и «Поставить в игру» — прямо на ней.
      setNote(
        prizeMods(getAdvent().data?.days[today - 1]?.prize).length
          ? tr("Подарок забран — осталось поставить его в игру")
          : tr("Подарок забран — он появится в «Библиотеке»"),
      );
      return undefined;
    }
    if (verdict === "claimed") {
      // Приз с модами остаётся на экране и становится «забранным»: здесь же его ставят. Прочие — как раньше, в «Библиотеку».
      if (prizeMods(getAdvent().data?.days[today - 1]?.prize).length) {
        setNote(tr("Подарок забран — осталось поставить его в игру"));
        return undefined;
      }
      setNote(tr("Подарок забран — он появится в «Библиотеке»"));
    } else if (verdict === "already") setNote(tr("Этот подарок уже забран"));
    else if (verdict === "closed")
      setNote(tr("День сменился — календарь обновлён"));
    else
      return setFailed(
        tr("Не получилось связаться с облаком. Попробуйте ещё раз."),
      );
    setReveal(0);
    return undefined;
  };

  const kind = !data
    ? status === "idle" || status === "loading"
      ? "loading"
      : status
    : null;
  const leftText =
    left === null
      ? ""
      : left === 0
        ? tr("Сегодня последний день")
        : pluralWord(left, [
            tr("До конца — {0} день"),
            tr("До конца — {0} дня"),
            tr("До конца — {0} дней"),
          ]).replace("{0}", left);

  return (
    <>
      <Dialog
        open
        size="wide"
        className="xmas-advent"
        title={tr("Адвент-календарь")}
        description={tr(
          "Каждый день — новый подарок. День меняется в 00:00 по Москве.",
        )}
        closeLabel={tr("Закрыть")}
        onClose={closeCalendar}
      >
        <div className="xmas-advent-body">
          <Garland width={1120} className="xmas-garland-dialog" />
          <SnowDrift seed="advent" height={28} />
          <Snow />
          {kind ? (
            <Message kind={kind} tr={tr} />
          ) : (
            <>
              <div className="xmas-progress">
                <b>{tr("Забрано {0} из 31").replace("{0}", claimed)}</b>
                <span className="xmas-meter">
                  <i
                    style={{ width: `${Math.round((claimed / 31) * 100)}%` }}
                  />
                </span>
                {leftText && (
                  <span className="xmas-left">
                    <Clock size={14} />
                    {leftText}
                  </span>
                )}
              </div>
              <div className="xmas-doors">
                {data.days.map((day) => (
                  <Door day={day} tr={tr} onPress={press} key={day.day} />
                ))}
              </div>
              <div className="xmas-foot">
                <div className="xmas-legend">
                  <span className="is-today">{tr("Сегодня")}</span>
                  <span className="is-claimed">{tr("Забрано")}</span>
                  <span className="is-missed">{tr("Пропущен — сгорает")}</span>
                  <span className="is-future">{tr("Скоро")}</span>
                </div>
                {(note || status === "offline") && (
                  <span className="xmas-toast" role="status">
                    <Sparkle size={14} />
                    {note || tr("Нет связи с облаком")}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </Dialog>
      {card && (
        <Postcard
          door={opened}
          today={today}
          claiming={advent.claiming}
          failed={failed}
          language={language}
          onClaim={claim}
          onGo={goTo}
          onClose={() => setReveal(0)}
        />
      )}
      {reveal > 0 && data && !card && (
        <Reveal
          key={reveal}
          day={reveal}
          door={data.days[reveal - 1]}
          claiming={advent.claiming}
          failed={failed}
          onClaim={claim}
          onLater={() => setReveal(0)}
        />
      )}
    </>
  );
}
