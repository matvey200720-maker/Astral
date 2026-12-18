/*
 * Облако закрыло вход посреди сеанса (журнал игрока 18.12.2026).
 *
 * Окно спрашивает сессию на старте и при переподключении, поэтому о закрытом
 * входе не знало: установки отказывали одна за другой, а экран входа появлялся
 * только после перезапуска. Теперь отказ установки каталога с этой причиной
 * просит окно спросить сессию ещё раз (`useCloudSession`), и оно само
 * показывает вход с объяснением.
 *
 * Зовут это только пути установки из каталога, не мастерская: человека нельзя
 * выбросить из редактора из-за фоновой загрузки модели.
 */

const SIGNED_OUT =
  /Sign in to (?:download|use) Astral|Astral cloud session is no longer valid|Вход в Astral закончился/i;
const EVENT = "astral:signed-out";

export const isSignedOut = (error) =>
  SIGNED_OUT.test(String(error?.message || error || ""));

/** Отказ — закрытый вход? Тогда окно проверит сессию. Возвращает тот же ответ. */
export function reportSignedOut(error) {
  if (!isSignedOut(error)) return false;
  globalThis.window?.dispatchEvent(new CustomEvent(EVENT));
  return true;
}

export function onSignedOut(listener) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
