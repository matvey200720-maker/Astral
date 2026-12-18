/*
 * «Своя модель» NPC в окне (14.12.2026): состояние выбранной модели и действия над ней. Всё считает главный процесс
 * (`apps/desktop/src/npc/custom/custom-service.js`); окно хранит только то, что он прислал: имя файла, числа отчёта и
 * контуры. Сам файл и путь окну не отдаются, модель никуда не уходит.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ownNpcModel, ownNpcModelSupported } from "../../../api.js";
import { DEMO_OWN, npcQaDemo } from "../../../closed-part/part-12.js";

/** Включена ли «Своя модель»: слово главного процесса (`window.modovik.npc.own`), в песочнице — демо-адрес. */
export function ownModelEnabled() {
  const bridge = globalThis.window?.modovik;
  if (bridge) return bridge.npc?.own === true && ownNpcModelSupported();
  return npcQaDemo();
}

const call = (input) =>
  ownNpcModelSupported() ? ownNpcModel(input) : DEMO_OWN.call(input);

const HEIGHT_WAIT_MS = 180;

/**
 * `status`: `idle` — ничего не выбрано, `busy` — подгоняем, `ready` — модель готова. `code` — код последнего отказа.
 * `state` — то, что прислал главный процесс (см. `publicState`).
 */
export function useOwnModel({ npcId, gameRoot, enabled, onReady = null }) {
  const [status, setStatus] = useState("idle");
  const [state, setState] = useState(null);
  const [code, setCode] = useState("");
  const alive = useRef(true);
  const pending = useRef(0);
  const timer = useRef(0);
  /* Файл выбран и модель готова — окно включает её у того NPC, для кого файл выбирали (`NpcStudio.jsx`); ползунок роста и
     восстановление состояния при открытии это не вызывают. */
  const ready = useRef(onReady);
  ready.current = onReady;
  /* Какой NPC открыт сейчас: ответ главного процесса про другого в окно не ложится. */
  const current = useRef(npcId);
  current.current = npcId;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.clearTimeout(timer.current);
    };
  }, []);

  /* Окно открыли заново или сменили NPC: что уже подготовлено в главном процессе — показываем сразу. */
  useEffect(() => {
    if (!enabled || !npcId) return undefined;
    let cancelled = false;
    setCode("");
    setState(null);
    setStatus("idle");
    call({ action: "state", id: npcId })
      .then((answer) => {
        if (cancelled || !answer?.ok) return;
        if (answer.state) {
          setState(answer.state);
          setStatus("ready");
        } else if (answer.busy) setStatus("busy");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled, npcId]);

  const apply = useCallback((answer, keep, announceFor = "") => {
    if (!alive.current) return;
    if (answer?.ok && answer.state) {
      if (announceFor) ready.current?.(announceFor, answer.state);
      if (announceFor && current.current !== announceFor) return;
      setState(answer.state);
      setStatus("ready");
      setCode("");
    } else if (answer?.ok) {
      /* Окно выбора закрыли без файла или подгонку отменили. */
      setStatus(keep ? "ready" : "idle");
    } else {
      setCode(answer?.code || "NPC_OWN_ERROR");
      setStatus(keep ? "ready" : "idle");
    }
  }, []);

  const choose = useCallback(async () => {
    if (!enabled || !npcId) return;
    const keep = Boolean(state);
    setCode("");
    setStatus("busy");
    try {
      apply(
        await call({
          action: "choose",
          id: npcId,
          gameRoot,
          height: state?.height?.after,
        }),
        keep,
        npcId,
      );
    } catch {
      apply({ ok: false, code: "NPC_OWN_ERROR" }, keep);
    }
  }, [apply, enabled, gameRoot, npcId, state]);

  const cancel = useCallback(() => {
    void call({ action: "cancel" }).catch(() => {});
  }, []);

  /* Ползунок: контур масштабируется сразу, главный процесс получает значение, когда рука остановилась. */
  const setHeight = useCallback(
    (ratio) => {
      if (!state) return;
      setState((current) =>
        current
          ? { ...current, height: { ...current.height, after: ratio } }
          : current,
      );
      window.clearTimeout(timer.current);
      const ticket = ++pending.current;
      timer.current = window.setTimeout(async () => {
        try {
          const answer = await call({
            action: "height",
            id: npcId,
            height: ratio,
          });
          if (ticket === pending.current) apply(answer, true);
        } catch {
          if (ticket === pending.current)
            apply({ ok: false, code: "NPC_OWN_ERROR" }, true);
        }
      }, HEIGHT_WAIT_MS);
    },
    [apply, npcId, state],
  );

  const clear = useCallback(() => {
    window.clearTimeout(timer.current);
    setState(null);
    setStatus("idle");
    setCode("");
    void call({ action: "clear", id: npcId }).catch(() => {});
  }, [npcId]);

  return { enabled, status, state, code, choose, cancel, setHeight, clear };
}
