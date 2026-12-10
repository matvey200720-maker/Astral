import { useEffect, useRef } from "react";

/*
 * Оболочка гоняет остановленные сетью загрузки заново сама (`auto-resume.js`). Здесь только крючок: расписание едет отдельным куском
 * (бюджет `main-*.js`) и подгружается, когда в очереди впервые появляется строка «Не удалось скачать».
 * `shell` — свежее состояние оболочки на каждую отрисовку: `queue` и `retry(queueId)` — тот же путь, что «Повторить».
 */
export function useAutoResume({ queue, retry }) {
  const latest = useRef(retry);
  latest.current = retry;
  const queueNow = useRef(queue);
  queueNow.current = queue;
  const loaded = useRef(null);
  const needed =
    Array.isArray(queue) &&
    queue.some((row) => row?.failed?.kind === "network");

  useEffect(() => {
    if (!needed || loaded.current) return undefined;
    let gone = false;
    let off = () => {};
    import("./auto-resume.js").then(
      ({ autoResume }) => {
        if (gone) return;
        loaded.current = autoResume;
        autoResume.bind((queueId) => latest.current?.(queueId));
        const online = () => autoResume.online();
        window.addEventListener("online", online);
        off = () => {
          window.removeEventListener("online", online);
          autoResume.bind(null);
          autoResume.dispose();
          loaded.current = null;
        };
        autoResume.sync(queueNow.current);
      },
      () => {},
    );
    return () => {
      gone = true;
      off();
    };
  }, [needed]);

  useEffect(() => {
    loaded.current?.sync(queue);
  }, [queue]);
}
