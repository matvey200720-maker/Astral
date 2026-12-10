import { Suspense, lazy } from "react";
import GameRunningActions from "./GameRunningActions.jsx";

/*
 * Кнопки под отказом во всплывашке оболочки: «Закрыть зависшую GTA V» под отказом «игра запущена» (`GameRunningActions.jsx`) и
 * «Очистить кэш сейчас» под отказом «мало места» (`FreeSpaceAction.jsx`). Каждая сама молчит, если отказ не про неё; куском по
 * запросу — в стартовый кусок окна кнопки не входят.
 */
const FreeSpaceAction = lazy(() => import("./FreeSpaceAction.jsx"));

/* Оболочка берёт всё про всплывашку одним импортом отсюда. */
export {
  holdNotice,
  noticeReadMs,
  noticeWords,
} from "./GameRunningActions.jsx";

export default function NoticeActions({ text, onBusy = undefined }) {
  return (
    <>
      <GameRunningActions text={text} onBusy={onBusy} />
      {/ASTRAL_INSUFFICIENT_SPACE|ENOSPC|Недостаточно места|Не хватает места/i.test(
        String(text || ""),
      ) ? (
        <Suspense fallback={null}>
          <FreeSpaceAction text={text} onBusy={onBusy} />
        </Suspense>
      ) : null}
    </>
  );
}
