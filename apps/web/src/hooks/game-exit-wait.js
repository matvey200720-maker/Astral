/*
 * Ждём, пока закроют GTA V (журнал игрока 27.11.2026: игра шла три часа, а подготовка стучалась в главный процесс каждые две
 * минуты — 34 отказа за час, каждый со стеком). Пока игру не закрыли, повторять подготовку нечем: отказ тот же. Раз в пять
 * секунд спрашиваем главный процесс, можно ли менять игру (тот же вопрос, что у отложенных установок, `deferred-resume.js`:
 * список процессов, миллисекунды), и когда можно — один раз зовём `onClosed`. Возвращает остановку.
 *
 * Если спросить не выходит (мост бросает исключение раз за разом), пять секунд не вечны: шаг растёт вдвое до двух минут, а на третьей
 * подряд неудаче один раз зовётся `onTrouble` (независимое чтение 27.11.2026: «если guard всегда кидает, опрос вечный»).
 */
export const GAME_EXIT_POLL_MS = 5_000;
export const GAME_EXIT_MAX_BACKOFF_MS = 120_000;
/** С какой по счёту неудачи подряд сказать об этом один раз. */
export const GAME_EXIT_TROUBLE_AFTER = 3;

/* Мост — ленивый модуль: в стартовый кусок окна он не входит, спрашиваем его уже по первому опросу. */
const askMain = async (gameId) =>
  (await import("../features/downloads/game-bridge.js")).inspectGameWritable(
    gameId,
  );

export function startGameExitWait({
  gameId,
  onClosed,
  guard = askMain,
  pollMs = GAME_EXIT_POLL_MS,
  onTrouble = undefined,
}) {
  let stopped = false;
  let failures = 0;
  let timer = null;
  const delay = () =>
    Math.min(
      pollMs * 2 ** Math.min(failures, 10),
      Math.max(GAME_EXIT_MAX_BACKOFF_MS, pollMs),
    );
  const schedule = () => {
    if (!stopped) timer = setTimeout(step, delay());
  };
  async function step() {
    if (stopped) return;
    try {
      const writable = await guard(gameId);
      failures = 0;
      if (stopped) return;
      if (writable?.ok) {
        stopped = true;
        onClosed();
        return;
      }
    } catch (error) {
      /* Не спросилось — спросим позже, но реже с каждой неудачей. */
      failures += 1;
      if (failures === GAME_EXIT_TROUBLE_AFTER && !stopped) onTrouble?.(error);
    }
    schedule();
  }
  schedule();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
