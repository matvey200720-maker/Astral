/*
 * Ограда для ожиданий, которые обязаны кончаться (разбор «метки зависли», 16.12.2026).
 *
 * Вызов главного процесса через мост окна не имеет срока: если ответа нет (движок молчит,
 * канал не подключён, окно ждёт то, что не придёт), обещание висит вечно, а вместе с ним —
 * строка «Читаю…», занятая кнопка и очередь установки. Выйти из такого состояния было
 * нечем, кроме перезапуска приложения. Здесь срок и общий вид отказа по сроку: окно ловит
 * его, пишет понятную строку и даёт «Прочитать ещё раз», не трогая приложение.
 */

/* Чтение файлов игры окном (значки, метки, узлы дорог): обычно секунды, медленный диск — десятки секунд. */
export const GAME_READ_TIMEOUT_MS = 120_000;

/* Вопрос «запущена ли GTA V» — это перебор процессов, а не чтение архивов. */
export const GAME_PROBE_TIMEOUT_MS = 15_000;

/* Подготовка своей картинки (разбор, холст, PNG) в окне: файл до 16 МБ, но не минуты. */
export const PICTURE_TIMEOUT_MS = 60_000;

export const BOUNDED_TIMEOUT = "BoundedTimeout";

export function boundedTimeoutError(label = "", ms = 0) {
  const error = new Error(
    `Ожидание не кончилось за ${Math.round(ms / 1000)} с${label ? ` (${label})` : ""}.`,
  );
  error.name = BOUNDED_TIMEOUT;
  error.code = "TIMEOUT";
  return error;
}

export const isBoundedTimeout = (error) => error?.name === BOUNDED_TIMEOUT;

/**
 * Ожидание со сроком. `work` — обещание или функция, которая его даёт (бросок внутри функции
 * становится отказом). Опоздавший ответ отбрасывается: срок уже решил исход.
 *
 * @template T
 * @param {Promise<T>|(() => Promise<T>|T)} work
 * @param {number} ms
 * @param {string} [label] что ждали — для журнала и тестов
 * @returns {Promise<T>}
 */
export function withTimeout(work, ms, label = "") {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(boundedTimeoutError(label, ms)), ms);
    const settle = (finish) => (value) => {
      clearTimeout(timer);
      finish(value);
    };
    new Promise((start) =>
      start(typeof work === "function" ? work() : work),
    ).then(settle(resolve), settle(reject));
  });
}
