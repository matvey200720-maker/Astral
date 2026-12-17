/*
 * Чтение из игры окном со сроком и повтором (разбор «метки зависли», 16.12.2026).
 *
 * Редакторы меток читают файлы игры через главный процесс: значок метки и узлы дорог («Метки и
 * GPS»), листы групповых меток, таблицу значков. Раньше ответ ждался без срока: не пришёл — строка
 * «Читаю…» оставалась навсегда, а повторить было нечем, кроме перезапуска приложения. Теперь
 * чтение кончается всегда: ответом, отказом или сроком (`GAME_READ_TIMEOUT_MS`), а `reload` читает
 * ещё раз. Ответ прежнего чтения, опоздавший к новому, отбрасывается.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { GAME_READ_TIMEOUT_MS, withTimeout } from "../utils/bounded.js";

const IDLE = Object.freeze({ status: "idle", value: null, error: null });

/**
 * @template T
 * @param {() => Promise<T>} read чтение; зовётся заново на каждую попытку
 * @param {{ enabled?: boolean, key?: string, timeoutMs?: number }} [options] `key` — что перечитывать при смене (папка игры)
 * @returns {{ status: "idle"|"loading"|"ready"|"error", value: T|null, error: Error|null, reload: () => void }}
 */
export function useGameRead(
  read,
  { enabled = true, key = "", timeoutMs = GAME_READ_TIMEOUT_MS } = {},
) {
  const [state, setState] = useState(IDLE);
  const [round, setRound] = useState(0);
  const readRef = useRef(read);
  readRef.current = read;

  useEffect(() => {
    if (!enabled) {
      setState(IDLE);
      return undefined;
    }
    let cancelled = false;
    setState({ status: "loading", value: null, error: null });
    withTimeout(() => readRef.current(), timeoutMs, "game-read").then(
      (value) => {
        if (!cancelled)
          setState({ status: "ready", value: value ?? null, error: null });
      },
      (error) => {
        if (!cancelled) setState({ status: "error", value: null, error });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, key, round, timeoutMs]);

  const reload = useCallback(() => setRound((value) => value + 1), []);
  return { ...state, reload };
}
