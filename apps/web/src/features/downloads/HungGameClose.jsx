import { useEffect, useRef, useState } from "react";
import Button from "../../components/ui/Button.jsx";
import Dialog from "../../components/ui/Dialog.jsx";
import { tr, useTr } from "../../locales/ui.js";
import { closeHungGame, listHungGames } from "./game-bridge.js";
import "./hung-game.css";

/*
 * «Закрыть зависшую GTA V» (26.11.2026). Появляется, только когда главный процесс уверен, что игра зависла (окна нет или оно
 * не отвечает, и процесс не только что запущен: `game-process-facts.js`). Сам Astral игру не закрывает: по кнопке спрашивает
 * подтверждение, а главный процесс перед закрытием проверяет всё заново.
 */
export const HUNG_POLL_MS = 10_000;
/* Пока открыто подтверждение, опрос чаще: «игра ожила» снимает окно за секунды, а не к следующему десятку (приёмка 27.11.2026: окно за 16 с не снялось). */
export const ASKING_POLL_MS = 3_000;
/* Пустой ответ при открытом подтверждении снимает окно со второго раза подряд: один сорвавшийся замер (PowerShell не ответил за 10 с) «ожила» не говорит. */
const EMPTY_TO_CLOSE = 2;

const OUTCOMES = {
  closed: "Зависшая GTA V закрыта",
  gone: "GTA V уже закрыта",
  responding: "GTA V снова отвечает — Astral её не закрывает",
  denied: "Не получилось закрыть GTA V: завершите её в диспетчере задач",
  /* Подтверждение было открыто, а зависшей игры в опросе уже нет: закрылась сама или ожила — закрывать нечего. */
  recovered: "GTA V больше не зависла — закрывать нечего",
};

export default function HungGameClose({
  pollMs = HUNG_POLL_MS,
  onBusy = undefined,
}) {
  useTr();
  const [games, setGames] = useState([]);
  const [asking, setAsking] = useState(null);
  const [outcome, setOutcome] = useState("");
  const [busy, setBusy] = useState(false);
  /* Всплывашка оболочки, в которой стоит кнопка, не исчезает, пока человек отвечает в окне подтверждения. Сообщаем только перемену: первое «не занят» её таймер не сбивает. */
  const wasBusy = useRef(false);
  useEffect(() => {
    const now = Boolean(asking) || busy;
    if (now === wasBusy.current) return;
    wasBusy.current = now;
    onBusy?.(now);
  }, [asking, busy, onBusy]);

  /* Открыто ли подтверждение сейчас — для опроса: он не пересоздаётся на каждый щелчок. */
  const askingNow = useRef(null);
  askingNow.current = asking;
  const confirming = Boolean(asking);
  const emptyStreak = useRef(0);

  useEffect(() => {
    let gone = false;
    const look = () =>
      listHungGames().then((found) => {
        if (gone) return;
        const empty = !found.length;
        emptyStreak.current = empty ? emptyStreak.current + 1 : 0;
        /* Первый пустой ответ при открытом подтверждении ничего не меняет: игра и окно остаются как были (без игры компонент пуст, и окно ушло бы вместе с ним). */
        if (empty && askingNow.current && emptyStreak.current < EMPTY_TO_CLOSE)
          return;
        setGames(found);
        /* Игра закрылась сама (или ожила), пока человек читал подтверждение: окно подтверждения снимается — иначе компонент без игры
           возвращал бы `null` с «занят», и всплывашка с отказом висела бы до следующего (независимое чтение 27.11.2026). */
        if (empty && askingNow.current) {
          setAsking(null);
          setOutcome("recovered");
        }
      });
    look();
    const timer = setInterval(
      look,
      confirming ? Math.min(pollMs, ASKING_POLL_MS) : pollMs,
    );
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [pollMs, confirming]);

  const game = games[0] || null;
  if (!game && !outcome) return null;

  async function confirm() {
    if (!asking || busy) return;
    setBusy(true);
    const answer = await closeHungGame(asking.pid);
    setBusy(false);
    setAsking(null);
    setOutcome(
      answer.closed
        ? "closed"
        : OUTCOMES[answer.reason]
          ? answer.reason
          : "denied",
    );
    if (answer.closed || answer.reason === "gone") setGames([]);
  }

  return (
    <div className="hung-game">
      {game ? (
        <>
          <p>
            {tr("GTA V запущена, но не отвечает: окна нет или оно зависло.")}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setOutcome("");
              setAsking(game);
            }}
          >
            {tr("Закрыть зависшую GTA V")}
          </Button>
        </>
      ) : null}
      {outcome ? <p role="status">{tr(OUTCOMES[outcome])}</p> : null}
      <Dialog
        open={Boolean(asking)}
        size="sm"
        title={tr("Закрыть зависшую GTA V?")}
        description={tr(
          "Всё, что не сохранено в игре, пропадёт. Закрывайте, только если игра и правда зависла.",
        )}
        closeLabel={tr("Закрыть")}
        onClose={() => setAsking(null)}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => setAsking(null)}>
              {tr("Отмена")}
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={confirm}
            >
              {tr("Закрыть игру")}
            </Button>
          </>
        }
      />
    </div>
  );
}
