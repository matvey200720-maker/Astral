import { Suspense, lazy } from "react";
import {
  describeInstallFailure,
  failureLine,
  familyOfWords,
} from "../../utils/installFailure.js";
import { isGameRunningRefusal } from "../../utils/game-running.js";

/*
 * Отказ «GTA V запущена» во всплывашке оболочки (журнал игрока 27.11.2026: зависшая игра без окна, а редакторы мастерской —
 * ReShade, Вайнвуд, эффекты попадания — отвечали одной строкой без кнопки). Всплывашка получает слова на языке окна из
 * семейств `game-running` и `game-hung` (`utils/installFailure.js`), держится дольше обычного отказа, а под ней — «Закрыть
 * зависшую GTA V» (`HungGameClose.jsx`): кнопка видна только когда главный процесс уверен, что игра зависла, и закрывает её
 * только по нажатию с подтверждением. Модуль ленивый для кнопки: в стартовый кусок окна она не входит.
 */
const HungGameClose = lazy(() => import("./HungGameClose.jsx"));

export const GAME_REFUSAL_NOTICE_MS = 20_000;
const ERROR_NOTICE_MS = 7_000;
const LONG_NOTICE_MS = 7_000;
const SHORT_NOTICE_MS = 3_200;

/* Отказы, что всплывашка говорит на языке окна и держит дольше: под ними кнопка («Закрыть зависшую GTA V», «Очистить кэш сейчас») или длинный совет. */
const SPOKEN_KINDS = new Set([
  "game-running",
  "game-hung",
  "game-stub",
  "no-space",
  /* Файл игры заменён другой сборкой: в отказе ещё и что нажать — читают долго. */
  "foreign-base",
]);
const spokenKind = (text) => {
  /* Готовые слова отказа («Файл игры занят. Закройте GTA V…») семьи не меняют; сырой отказ движка разбирается. */
  const kind =
    familyOfWords(text) ??
    describeInstallFailure({ message: String(text || "") }, "ru")?.kind;
  return SPOKEN_KINDS.has(kind) ? kind : "";
};

/** Сколько показывать всплывашку: отказ читают дольше, отказ «игра запущена» и «мало места» — ещё дольше, чтобы успеть нажать кнопку. */
export function noticeReadMs(text, tone) {
  if (tone === "error" && spokenKind(text)) return GAME_REFUSAL_NOTICE_MS;
  if (tone === "error") return ERROR_NOTICE_MS;
  return String(text || "").length > 120 ? LONG_NOTICE_MS : SHORT_NOTICE_MS;
}

/** Человек отвечает в окне подтверждения под всплывашкой — не убирать её; ответил — ещё несколько секунд на чтение итога. */
export function holdNotice(timerRef, setNotice, busy) {
  window.clearTimeout(timerRef.current);
  if (!busy)
    timerRef.current = window.setTimeout(
      () => setNotice(null),
      ERROR_NOTICE_MS,
    );
}

/** Слова всплывашки: отказ «игра запущена» и «мало места» — на языке окна (с диском и гигабайтами), остальное как пришло. */
export function noticeWords(text, language, tone = "error") {
  if (tone !== "error" || !spokenKind(text)) return text;
  const failure = describeInstallFailure({ message: String(text) }, language);
  return failure ? failureLine(failure) : text;
}

/** Кнопка под отказом «игра запущена»; `onBusy(true)` — человек отвечает в окне подтверждения, всплывашку не убирать. */
export default function GameRunningActions({ text, onBusy = undefined }) {
  if (!isGameRunningRefusal(text)) return null;
  return (
    <Suspense fallback={null}>
      <HungGameClose onBusy={onBusy} />
    </Suspense>
  );
}
