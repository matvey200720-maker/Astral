import { useCallback, useEffect, useRef, useState } from "react";
import { checkLauncherPaths, pointLauncherPaths } from "../../api.js";
import DesktopOverlayPortal from "../../components/desktop/overlays/DesktopOverlayPortal.jsx";
import Button from "../../components/ui/Button.jsx";
import { tr, useTr } from "../../locales/ui.js";
import {
  launcherNames,
  mainIsWaiting,
  majesticBlocksSwitch,
  noticeKindOf,
  otherPathLaunchers,
  outcomeWaitsForLauncher,
  pairsOf,
  runningViaMajestic,
  wrongLaunchers,
} from "./launcher-path-state.js";
import {
  hiddenPairs,
  hidePairs,
  markSeen,
  seenPairs,
} from "./launcher-path-memory.js";
import { useInstallSettled } from "./install-settled.js";
import { useToastLift } from "./toast-lift.js";
import "./launcher-path-notice.css";

/*
 * «Игра запущена не из папки с модами» (журнал игрока 27.11.2026): Astral собрал вторую папку и ставил моды в неё, а человек играл
 * из исходной папки Rockstar — моды в игре не появились, и ничего об этом не говорило. Плашка стоит в доке подготовки и называет
 * по-простому: откуда запущена игра, где стоят моды и что сделать. Стоит карточкой в углу окна, в слое оверлеев оболочки: док
 * подготовки скрыт (`product-v5.css`), и плашка в нём никому не была бы видна. Кнопка «Переключить путь» направляет лаунчеры Majestic и RAGE MP на
 * папку с модами (`rockstar-delivery.js: repointLaunchers`) — только по нажатию. Открытый Majestic держит настройки в памяти:
 * плашка говорит закрыть его и, пока человек не нажал «Не ждать», переключает путь сама, когда он закроется. Если игру запустили
 * прямо из Rockstar Launcher (он всегда запускает исходную папку), лаунчеры не помогут: сказано, как запустить игру с модами —
 * кнопкой «Запустить» в Astral (`launchGame`: стартует `GTA5.exe` из папки выбранной цели, то есть из второй папки).
 */
export const CHECK_POLL_MS = 120_000;
export const WAIT_POLL_MS = 4_000;
export const MAIN_WAIT_POLL_MS = 10_000;
const DONE_SHOWN_MS = 6_000;

/* «Игра запущена из исходной папки»: скрыто до следующего запуска Astral (она привязана к запущенному процессу, и после перезапуска проблема либо ушла, либо
   осталась и плашка вправе вернуться); одна плашка на пару «папка с модами — исходная папка». Плашки про лаунчеры («лаунчер откроет игру из исходной папки», спокойная
   строка про чужую папку) помнятся между запусками по паре «лаунчер — путь» (`launcher-path-memory.js`). */
const hidden = new Set();
const keyOf = (check) => `${check?.copy?.path}|${check?.copy?.original}`;
/* «Не ждать»: главный процесс ждёт закрытия Majestic сам (он ставит ожидание при сборке и подготовке, не дожидаясь нажатия), и отказ человека снимает ожидание и помнится до
   следующего запуска окна или нового нажатия «Переключить путь». */
const declined = new Set();

export default function LauncherPathNotice({
  gameId,
  preparationStatus = "",
  pollMs = CHECK_POLL_MS,
  waitMs = WAIT_POLL_MS,
  watchMs = MAIN_WAIT_POLL_MS,
}) {
  useTr();
  const [check, setCheck] = useState(null);
  /* idle | working | waiting (ждём закрытия Majestic) | failed | done */
  const [phase, setPhase] = useState("idle");
  /* Установка закончилась, пока плашка стоит: заголовок говорит об этом прямо (второе место плашки). */
  const [afterInstall, setAfterInstall] = useState(false);
  const [, forgetHidden] = useState(0);
  const alive = useRef(true);
  const lastGame = useRef(gameId);
  /* Вопрос уже летит (интервал и `focus` могут столкнуться): второй не отправляем, берём ответ первого. */
  const inflight = useRef(null);
  /* Какую спокойную строку показали в этом окне: она остаётся, пока человек не скроет, хотя «один раз» уже записано. */
  const calmShown = useRef("");
  /* Плашка стоит над тостом действий, какой бы он ни был высоты (`toast-lift.js`). */
  const liftRef = useToastLift();

  const refresh = useCallback(() => {
    if (!gameId) return Promise.resolve(null);
    if (inflight.current) return inflight.current;
    const asked = (async () => {
      const next = await checkLauncherPaths({ targetId: gameId }).catch(
        () => null,
      );
      if (alive.current && lastGame.current === gameId) setCheck(next);
      return next;
    })().finally(() => {
      inflight.current = null;
    });
    inflight.current = asked;
    return asked;
  }, [gameId]);

  useEffect(() => {
    alive.current = true;
    lastGame.current = gameId;
    inflight.current = null;
    setCheck(null);
    setPhase("idle");
    void refresh();
    const timer = setInterval(() => void refresh(), pollMs);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      alive.current = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [gameId, pollMs, refresh]);

  const settled = useCallback(() => {
    setAfterInstall(true);
    void refresh();
  }, [refresh]);
  useInstallSettled(settled);
  /* Всё в порядке — слова про «установка закончена» уходят вместе с плашкой. */
  useEffect(() => {
    if (check && !noticeKindOf(check)) setAfterInstall(false);
  }, [check]);

  /* Подготовка закончилась: вторая папка и пути лаунчеров только что менялись — спросим заново. */
  useEffect(() => {
    if (preparationStatus === "ready") void refresh();
  }, [preparationStatus, refresh]);

  const point = useCallback(async () => {
    setPhase("working");
    declined.clear();
    try {
      const answer = await pointLauncherPaths({ targetId: gameId });
      if (!alive.current) return;
      setCheck(answer?.check ?? null);
      if (outcomeWaitsForLauncher(answer?.outcome)) setPhase("waiting");
      else if (wrongLaunchers(answer?.check).length) setPhase("failed");
      else setPhase("done");
    } catch {
      if (alive.current) setPhase("failed");
    }
  }, [gameId]);

  /* Главный процесс уже ждёт закрытия Majestic (его поставила сборка, подготовка или прежнее нажатие, а окно открылось позже): путь переключит он сам, окну остаётся показать
     ожидание и, когда Majestic закроется, сказать, что путь переключён. Опрос реже, чем у ожидания по нажатию: переключает не окно. Условие опроса — простое да/нет
     (`mainWait`), а «переключено» узнаётся отдельно по смене ответа: иначе первый же ответ снимал бы свой же опрос, не договорив. */
  const mainWait =
    phase !== "waiting" && mainIsWaiting(check) && !declined.has(keyOf(check));
  useEffect(() => {
    if (!mainWait) return undefined;
    const timer = setInterval(() => void refresh(), watchMs);
    return () => clearInterval(timer);
  }, [mainWait, refresh, watchMs]);
  const wasMainWaiting = useRef(false);
  useEffect(() => {
    if (
      wasMainWaiting.current &&
      !mainIsWaiting(check) &&
      !noticeKindOf(check) &&
      check?.launchers?.majestic?.state === "on-copy"
    )
      setPhase("done");
    wasMainWaiting.current =
      mainIsWaiting(check) && !declined.has(keyOf(check));
  }, [check]);

  /* «Не ждать»: ожидание снимается и в главном процессе, иначе путь переключился бы вопреки отказу. */
  const stopWaiting = useCallback(() => {
    declined.add(keyOf(check));
    setPhase("idle");
    void pointLauncherPaths({ targetId: gameId, stop: true })
      .then((answer) => {
        if (alive.current && lastGame.current === gameId && answer?.check)
          setCheck(answer.check);
      })
      .catch(() => {});
  }, [check, gameId]);

  /* Ждём закрытия Majestic: после нажатия человека, и только пока он не отказался («Не ждать»). */
  useEffect(() => {
    if (phase !== "waiting") return undefined;
    /* «Не ждать» (или выход из ожидания иначе) снимает эффект, но уже летящий вопрос возвращается позже: после него фаза должна быть всё ещё «ждём»,
       иначе он переключил бы путь вопреки отказу (независимое чтение 27.11.2026). */
    let cancelled = false;
    const timer = setInterval(async () => {
      const next = await refresh();
      if (cancelled || !alive.current) return;
      if (!next || !majesticBlocksSwitch(next)) {
        cancelled = true;
        clearInterval(timer);
        if (next && wrongLaunchers(next).length) await point();
        else setPhase("done");
      }
    }, waitMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [phase, refresh, point, waitMs]);

  /* Спокойная строка про чужую третью папку: один раз на пару «лаунчер — путь» (записывается при первом показе), пока не скрыта. */
  const kind = noticeKindOf(check);
  const calmPairs =
    kind === "launcher-other-path"
      ? pairsOf(check, otherPathLaunchers(check))
      : [];
  const calmKey = calmPairs.join("\n");
  const calmVisible = (() => {
    if (!calmPairs.length) return false;
    const gone = hiddenPairs();
    if (calmPairs.every((pair) => gone.has(pair))) return false;
    if (calmShown.current === calmKey) return true;
    const known = seenPairs();
    return calmPairs.some((pair) => !known.has(pair));
  })();
  useEffect(() => {
    if (!calmVisible || calmShown.current === calmKey) return;
    calmShown.current = calmKey;
    markSeen(calmPairs);
    // calmPairs целиком — в calmKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calmVisible, calmKey]);

  useEffect(() => {
    if (phase !== "done") return undefined;
    const timer = setTimeout(() => setPhase("idle"), DONE_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  if (phase === "done")
    return (
      <DesktopOverlayPortal>
        <div
          ref={liftRef}
          className="launcher-path-notice is-done astral-glass-surface"
          data-glass="panel"
          role="status"
        >
          <p>
            {tr(
              "Путь переключён: лаунчер теперь запускает игру из папки с модами Astral. Закройте игру, если она запущена, и запустите её снова.",
            )}
          </p>
        </div>
      </DesktopOverlayPortal>
    );

  if (!kind) return null;

  /* Лаунчер смотрит в чужую третью папку: спокойная строка, не плашка «моды не появятся». */
  if (kind === "launcher-other-path") {
    if (!calmVisible) return null;
    const others = otherPathLaunchers(check);
    const folders = [
      ...new Set(others.map((id) => check.launchers[id].path)),
    ].join(", ");
    return (
      <DesktopOverlayPortal>
        <div
          ref={liftRef}
          className="launcher-path-notice is-calm astral-glass-surface"
          data-glass="panel"
          role="status"
        >
          <p>
            {tr(
              "{launchers} открывает игру из другой папки ({folders}), не из папки с модами Astral. Если так и задумано, делать ничего не нужно.",
            )
              .replaceAll("{launchers}", launcherNames(others))
              .replaceAll("{folders}", folders)}
          </p>
          <div className="launcher-path-actions">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                hidePairs(calmPairs);
                forgetHidden((count) => count + 1);
              }}
            >
              {tr("Не показывать для этого пути")}
            </Button>
          </div>
        </div>
      </DesktopOverlayPortal>
    );
  }

  if (kind === "from-original" && hidden.has(keyOf(check))) return null;
  const wrongAll = wrongLaunchers(check);
  /* «Скрыть» у плашки про лаунчеры помнится между запусками по паре «лаунчер — путь»: скрытые лаунчеры в ней не называются. */
  const gone = kind === "launchers-elsewhere" ? hiddenPairs() : null;
  const wrong = gone
    ? wrongAll.filter((id) => !gone.has(pairsOf(check, [id])[0]))
    : wrongAll;
  if (kind === "launchers-elsewhere" && !wrong.length) return null;
  const names = launcherNames(wrong);
  const place = {
    "{copy}": check.copy.path,
    "{original}": check.copy.original,
    "{launchers}": names,
  };
  const say = (text) =>
    Object.entries(place).reduce(
      (line, [slot, value]) => line.replaceAll(slot, value),
      tr(text),
    );
  const waitingNow =
    phase === "waiting" ||
    (mainIsWaiting(check) && !declined.has(keyOf(check)));
  const waitingOnMajestic = waitingNow || majesticBlocksSwitch(check);
  const viaMajestic = kind === "from-original" && runningViaMajestic(check);

  return (
    <DesktopOverlayPortal>
      <div
        ref={liftRef}
        className="launcher-path-notice astral-glass-surface"
        data-glass="panel"
        role="status"
      >
        <p className="launcher-path-title">
          {afterInstall
            ? tr("Установка закончена, но моды в игре не появятся")
            : kind === "from-original"
              ? tr("Игра запущена не из папки с модами")
              : tr("Лаунчер откроет игру не из папки с модами")}
        </p>
        <p>
          {viaMajestic
            ? say(
                "Игра запущена через Majestic Launcher из исходной папки ({original}), а моды Astral стоят во второй папке ({copy}) — в запущенной игре их нет. Закройте игру и Majestic Launcher полностью (и значок у часов): Astral сам переключит в нём путь, и игра откроется с модами.",
              )
            : kind === "from-original"
              ? say(
                  "Игра запущена из исходной папки ({original}), а моды Astral стоят во второй папке ({copy}) — в запущенной игре их нет. Закройте игру и запустите её кнопкой «Запустить» в Astral: она стартует игру из папки с модами.",
                )
              : say(
                  "{launchers} запускает игру не из папки с модами Astral ({copy}), поэтому моды в ней не появятся.",
                )}
        </p>
        {kind === "from-original" && !viaMajestic && wrong.length > 0 && (
          <p>
            {say(
              "Чтобы {launchers} тоже открывал игру из папки с модами, переключите в нём путь.",
            )}
          </p>
        )}
        {phase === "failed" && (
          <p className="launcher-path-problem">
            {say(
              "Путь в {launchers} переключить не удалось. Укажите папку {copy} в самом лаунчере сервера.",
            )}
          </p>
        )}
        {waitingOnMajestic && (
          <p>
            {waitingNow
              ? tr(
                  "Закройте Majestic Launcher полностью: и окно, и значок у часов (правой кнопкой мыши по нему — закрыть). Пока он открыт, он вернёт старый путь. Как только он закроется, Astral сам переключит путь.",
                )
              : tr(
                  "Majestic Launcher открыт: закройте его полностью, в том числе значок у часов, затем нажмите «Переключить путь».",
                )}
          </p>
        )}
        <div className="launcher-path-actions">
          {wrong.length > 0 && !waitingNow && (
            <Button
              variant="secondary"
              size="sm"
              disabled={phase === "working"}
              onClick={() => void point()}
            >
              {tr("Переключить путь")}
            </Button>
          )}
          {waitingNow && (
            <Button variant="ghost" size="sm" onClick={stopWaiting}>
              {tr("Не ждать")}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (kind === "launchers-elsewhere")
                hidePairs(pairsOf(check, wrong));
              else hidden.add(keyOf(check));
              forgetHidden((count) => count + 1);
            }}
          >
            {tr("Скрыть")}
          </Button>
        </div>
      </div>
    </DesktopOverlayPortal>
  );
}
