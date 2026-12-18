/*
 * Данные редактора «NPC» (13.12.2026): какие педы лежат в игре, что из них уже стоит от Astral и тело выбранного педа.
 *
 * Тело читает поток чтения игры (`apps/desktop/src/npc/npc-reads.js`): GLB с сетками и листами цвета из файлов самой игры. Окно
 * держит несколько прочитанных — переключение между педом и донором не ждёт чтения заново. Без Astral Desktop и без игры (браузер,
 * песочница) файлов игры нет: окно честно говорит об этом, а не рисует образец.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO_ANIMATION, DEMO_LIST, npcQaDemo } from "../../../closed-part/part-12.js";
import { npcReadCode } from "./npc-read-text.js";
import {
  hasDesktopBridge,
  listNpc,
  readNpc,
  readNpcAnimation,
  readNpcTrack,
} from "../../../api.js";

/**
 * Список педов игры (все люди-NPC, 17.12.2026: `models` по порядку игры, `byId` — они же по id). `status`: `loading`, `ready`
 * (запись педа: `gender`, `archive` — цель общей заплатки, `installed`; `clips` — общий
 * архив анимаций и то, что от Astral по нему стоит), `staged` (игры нет), `error`. `reload()` читает заново — после «Применить» и «Убрать из игры».
 */
export function useNpcList(gameRoot) {
  const [state, setState] = useState({
    status: hasDesktopBridge() ? "loading" : "staged",
    byId: {},
    models: [],
    clips: null,
    reason: "",
  });
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (npcQaDemo()) {
      setState({ status: "ready", ...DEMO_LIST, reason: "" });
      return undefined;
    }
    if (!hasDesktopBridge() || !gameRoot) {
      setState({
        status: "staged",
        byId: {},
        models: [],
        clips: null,
        reason: "",
      });
      return undefined;
    }
    let cancelled = false;
    setState((current) => ({ ...current, status: "loading" }));
    listNpc({ gameRoot })
      .then((answer) => {
        if (cancelled) return;
        if (!answer) {
          setState({
            status: "staged",
            byId: {},
            models: [],
            clips: null,
            reason: "",
          });
          return;
        }
        /* Только те, чьи файлы лежат в игре: остальных править нечем. */
        const models = (answer.models || []).filter((model) => model.present);
        setState({
          status: "ready",
          byId: Object.fromEntries(models.map((model) => [model.id, model])),
          models,
          clips: answer.clips || null,
          reason: "",
        });
      })
      .catch((error) => {
        if (!cancelled)
          setState({
            status: "error",
            byId: {},
            models: [],
            clips: null,
            reason: npcReadCode(error) || "NPC_READ",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [gameRoot, round]);
  const reload = useCallback(() => setRound((value) => value + 1), []);
  return { ...state, reload };
}

/* Прочитанные тела: не больше шести, давно не открывавшиеся уходят первыми. Ключ — игра, пед и донор. */
const KEEP = 6;
const cache = new Map();
const flights = new Map();

function remember(key, value) {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > KEEP) cache.delete(cache.keys().next().value);
}

/** Прочитать тело педа (с донором или без) или взять уже прочитанное. */
export function loadNpc(gameRoot, id, donor = "") {
  const key = `${gameRoot}|${id}|${donor}`;
  if (cache.has(key)) {
    const value = cache.get(key);
    remember(key, value);
    return Promise.resolve(value);
  }
  if (!flights.has(key))
    flights.set(
      key,
      readNpc({ gameRoot, id, ...(donor ? { donor } : {}) })
        .then((value) => {
          if (value) remember(key, value);
          return value;
        })
        .finally(() => flights.delete(key)),
    );
  return flights.get(key);
}

/** Тело выбранного педа: `{ status: "idle|loading|ready|error|staged", model, reason, id, donor }`. */
export function useNpcModel(gameRoot, id, donor = "") {
  const [state, setState] = useState({
    status: "idle",
    model: null,
    reason: "",
    id: "",
    donor: "",
  });
  const latest = useRef(0);
  useEffect(() => {
    const ticket = ++latest.current;
    if (!id) {
      setState({ status: "idle", model: null, reason: "", id: "", donor: "" });
      return undefined;
    }
    if (!hasDesktopBridge() || !gameRoot) {
      setState({ status: "staged", model: null, reason: "", id, donor });
      return undefined;
    }
    setState((current) => ({
      status: "loading",
      model:
        current.id === id && current.donor === donor ? current.model : null,
      reason: "",
      id,
      donor,
    }));
    loadNpc(gameRoot, id, donor)
      .then((model) => {
        if (latest.current !== ticket) return;
        setState(
          model
            ? { status: "ready", model, reason: "", id, donor }
            : { status: "staged", model: null, reason: "", id, donor },
        );
      })
      .catch((error) => {
        if (latest.current === ticket)
          setState({
            status: "error",
            model: null,
            reason: npcReadCode(error) || "NPC_READ",
            id,
            donor,
          });
      });
    return () => {
      latest.current += 1;
    };
  }, [gameRoot, id, donor]);
  return state;
}

/** Забыть прочитанное (после смены игры). */
export const forgetNpc = () => {
  cache.clear();
  animations.clear();
  tracks.clear();
};

const animations = new Map();

/**
 * Анимация педа: что он играет, стоя без дела, чем её можно заменить и кто ещё в игре играет ту же. `status`: `idle` (пед без
 * анимации или игры нет), `loading`, `ready` (`idle`, `sources`, `users`), `error`. Читается один раз на игру и педа.
 */
export function useNpcAnimation(gameRoot, id, wanted) {
  const [state, setState] = useState({
    status: "idle",
    idle: null,
    sources: [],
    users: [],
    reason: "",
  });
  useEffect(() => {
    if (wanted && npcQaDemo()) {
      setState({ status: "ready", ...DEMO_ANIMATION, reason: "" });
      return undefined;
    }
    if (!wanted || !id || !gameRoot || !hasDesktopBridge()) {
      setState({
        status: "idle",
        idle: null,
        sources: [],
        users: [],
        reason: "",
      });
      return undefined;
    }
    const key = `${gameRoot}|${id}`;
    if (animations.has(key)) {
      setState({ status: "ready", ...animations.get(key), reason: "" });
      return undefined;
    }
    let cancelled = false;
    setState((current) => ({ ...current, status: "loading" }));
    readNpcAnimation({ gameRoot, id })
      .then((answer) => {
        if (cancelled) return;
        if (!answer) {
          setState({
            status: "idle",
            idle: null,
            sources: [],
            users: [],
            reason: "",
          });
          return;
        }
        const value = {
          idle: answer.idle || null,
          sources: answer.sources || [],
          users: answer.users || [],
        };
        animations.set(key, value);
        setState({ status: "ready", ...value, reason: "" });
      })
      .catch((error) => {
        if (!cancelled)
          setState({
            status: "error",
            idle: null,
            sources: [],
            users: [],
            reason: npcReadCode(error) || "NPC_READ",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [gameRoot, id, wanted]);
  return state;
}

/* Дорожки: не больше четырёх, давно не открывавшиеся уходят первыми. Ключ — игра, пед и словарь анимации. */
const TRACK_KEEP = 4;
const tracks = new Map();

/**
 * Дорожка анимации педа для кадра: `source` — выбранный словарь анимации (`""` — то, что пед играет сам). `status`: `idle` (игры или
 * Desktop нет), `loading`, `ready` (`track`), `error` (кадр остаётся в стойке привязки, анимацию окно не придумывает).
 */
export function useNpcTrack(gameRoot, id, source = "", wanted = true) {
  const [state, setState] = useState({
    status: "idle",
    track: null,
    key: "",
    reason: "",
  });
  useEffect(() => {
    if (!wanted || !id || !gameRoot || !hasDesktopBridge() || npcQaDemo()) {
      setState({ status: "idle", track: null, key: "", reason: "" });
      return undefined;
    }
    const key = `${gameRoot}|${id}|${source}`;
    if (tracks.has(key)) {
      const value = tracks.get(key);
      tracks.delete(key);
      tracks.set(key, value);
      setState({ status: "ready", track: value, key, reason: "" });
      return undefined;
    }
    let cancelled = false;
    /* Новая дорожка читается — пед доигрывает прежнюю, а не падает в стойку привязки (руки в стороны). */
    setState((current) => ({
      status: "loading",
      track: current.track,
      key,
      reason: "",
    }));
    readNpcTrack({ gameRoot, id, ...(source ? { source } : {}) })
      .then((answer) => {
        if (cancelled) return;
        const track = answer?.track || null;
        if (track) {
          tracks.set(key, track);
          while (tracks.size > TRACK_KEEP)
            tracks.delete(tracks.keys().next().value);
        }
        setState({
          status: track ? "ready" : "idle",
          track,
          key,
          reason: "",
        });
      })
      .catch((error) => {
        if (!cancelled)
          setState({
            status: "error",
            track: null,
            key,
            reason: npcReadCode(error) || "NPC_READ",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [gameRoot, id, source, wanted]);
  return state;
}
