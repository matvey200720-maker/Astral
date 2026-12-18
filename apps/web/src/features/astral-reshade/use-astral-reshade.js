/*
 * Состояние страницы «Astral ReShade» (15.12.2026). Три источника, и страница
 * не придумывает ничего сверх них:
 *   - что стоит в играх — ответ главного процесса: `useReshade` (то же, что
 *     читала прежняя вкладка: места, записи установок, DLSS 5, пакет) плюс
 *     `astralReshade.read` (есть ли файлы дополнения в поставке, не старее ли
 *     они поставленных, запущена ли игра);
 *   - настройки — один файл `settings.json` (`astralReshade.readSettings`),
 *     его пишут приложение и панель в игре; окно перечитывает его, когда
 *     пользователь вернулся в него из игры;
 *   - числа DLSS 5 и выбор пакета — как в прежней вкладке (`use-reshade.js`).
 *
 * Ответы главного процесса, на которые рассчитана страница (`astral-reshade-ipc.js`):
 *   read({ gameRoot })          → { files: { available, version }, stale, gameRunning, liveWorks }
 *   readSettings()              → { settings, status: "ok" | "missing" | "broken" | "newer" | "busy" }
 *                                  (`busy` — файл в этот миг держит панель в игре: окно оставляет прежнее
 *                                  и ничего не затирает)
 *   writeSettings({ patch, language }) → { settings, status, skipped: [путь поля] }
 *   connect({ gameRoot, language }) / disconnect({ gameRoot }) → ответ `applyReshade`
 *                                  (`targets: [{ id, action }]`), как у прежних каналов.
 * `settings` — модель `readAstralSettings` (`@modovik/optimizer/astral-reshade-settings.js`).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readAstralSettings } from "@modovik/optimizer/astral-reshade-settings.js";

import {
  astralReshadeAvailable,
  connectAstralReshade,
  disconnectAstralReshade,
  readAstralReshade,
  readAstralReshadeSettings,
  sanitizeDesktopErrorMessage,
  writeAstralReshadeSettings,
} from "../../api.js";
import { tr, useUiLanguage } from "../../locales/ui.js";
import { reshadeCopyFor } from "../reshade/reshade-copy.js";
import { outcomeParts } from "../reshade/reshade-outcome.js";
import { reshadePageCopyFor } from "../reshade/reshade-page-copy.js";
import { useReshade } from "../reshade/use-reshade.js";
import { keyText } from "./key-codes.js";

/* Игра запущена: раз в несколько секунд смотрим, не закрыли ли её. */
const GAME_POLL_MS = 4000;

/**
 * Состояние мест: `on` — подключено, `stale` — подключено, но файлы не те
 * (нет или изменены, или в поставке свежее), `support` — Majestic подключён,
 * а поддержка модов в его лаунчере выключена, `ready` — можно подключить,
 * `absent` — места нет (игра или лаунчер не найдены).
 */
export function astralPlaces(state, stale = false) {
  return (state?.targets || []).map((target) => {
    const on = target.installed === true && target.project?.astral === true;
    let kind = target.available ? "ready" : "absent";
    if (on) {
      if (stale || target.missing > 0 || target.changed > 0) kind = "stale";
      else if (target.id === "majestic" && target.modSupport !== true)
        kind = "support";
      else kind = "on";
    }
    return { id: target.id, kind };
  });
}

export const placeConnected = (place) =>
  place.kind === "on" || place.kind === "stale" || place.kind === "support";

export function useAstralReshade(onNotice) {
  const language = useUiLanguage();
  const bridge = astralReshadeAvailable();
  const ctrl = useReshade(onNotice);
  const { gameRoot, state, refresh } = ctrl;
  const [extra, setExtra] = useState(null);
  const [filed, setFiled] = useState(null);
  const [own, setOwn] = useState("");
  const queue = useRef(Promise.resolve());

  const fail = useCallback(
    (error) => onNotice?.(sanitizeDesktopErrorMessage(error), "error"),
    [onNotice],
  );

  const reload = useCallback(async () => {
    if (!bridge) return;
    try {
      setExtra(await readAstralReshade({ gameRoot }));
    } catch (error) {
      fail(error);
    }
  }, [bridge, gameRoot, fail]);
  const reloadSettings = useCallback(async () => {
    if (!bridge) return;
    try {
      const answer = await readAstralReshadeSettings();
      /* Файл занят панелью — остаётся то, что окно уже прочитало. */
      setFiled((last) => (answer?.status === "busy" && last ? last : answer));
    } catch (error) {
      fail(error);
    }
  }, [bridge, fail]);

  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    void reloadSettings();
  }, [reloadSettings]);

  /* Панель в игре пишет тот же файл: вернулись в окно — перечитали. */
  useEffect(() => {
    if (!bridge) return undefined;
    const onFocus = () => void reloadSettings();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [bridge, reloadSettings]);

  const gameRunning = extra?.gameRunning === true;
  useEffect(() => {
    if (!gameRunning) return undefined;
    const timer = setInterval(() => void reload(), GAME_POLL_MS);
    return () => clearInterval(timer);
  }, [gameRunning, reload]);

  const settings = useMemo(() => readAstralSettings(filed?.settings), [filed]);
  const settingsStatus = filed?.status ?? "ok";
  const places = useMemo(
    () => astralPlaces(state, extra?.stale === true),
    [state, extra],
  );
  const connected = places.some(placeConnected);

  /* Правки настроек идут по одной, в порядке нажатий: два ответа не должны разойтись. */
  const patchSettings = useCallback(
    (patch) => {
      const run = async () => {
        try {
          const answer = await writeAstralReshadeSettings({ patch, language });
          if (answer?.status === "busy") {
            onNotice?.(tr("Файл настроек занят, повторите."), "error");
            return false;
          }
          setFiled(answer);
          if (answer?.skipped?.length) {
            onNotice?.(
              tr("Не записано: {0}").replace("{0}", answer.skipped.join(", ")),
              "error",
            );
            return false;
          }
          return true;
        } catch (error) {
          fail(error);
          return false;
        }
      };
      const next = queue.current.then(run, run);
      queue.current = next;
      return next;
    },
    [language, onNotice, fail],
  );

  /* Язык панели «как в приложении»: сменили язык окна — файл узнаёт об этом. */
  const languageSent = useRef(null);
  useEffect(() => {
    if (!bridge || !connected || settingsStatus !== "ok" || !filed) return;
    if (settings.appLanguage === language || languageSent.current === language)
      return;
    languageSent.current = language;
    void patchSettings({});
  }, [
    bridge,
    connected,
    settingsStatus,
    filed,
    settings,
    language,
    patchSettings,
  ]);

  const doing = useCallback(
    async (kind, run) => {
      setOwn(kind);
      try {
        return await run();
      } catch (error) {
        fail(error);
        return null;
      } finally {
        setOwn("");
      }
    },
    [fail],
  );

  const afterWrite = useCallback(async () => {
    await refresh();
    await reload();
    await reloadSettings();
  }, [refresh, reload, reloadSettings]);

  const connect = useCallback(
    () =>
      doing("connect", async () => {
        const result = await connectAstralReshade({ gameRoot, language });
        await afterWrite();
        const done = (result?.targets || []).some(
          (item) => item.action === "installed",
        );
        const parts = outcomeParts(
          result,
          state,
          reshadePageCopyFor(language),
          reshadeCopyFor(language),
        );
        if (!done) {
          onNotice?.(
            tr("Подключить не удалось: {0}").replace(
              "{0}",
              parts.skipped || tr("подходящего места нет"),
            ),
            "error",
          );
          return result;
        }
        const opened = tr(
          "Astral ReShade подключён. Панель в игре открывается клавишей {0}.",
        ).replace("{0}", keyText(settings.keys.panel));
        onNotice?.(
          [
            opened,
            parts.skipped
              ? tr("Не подключено: {0}.").replace("{0}", parts.skipped)
              : "",
            parts.support,
          ]
            .filter(Boolean)
            .join(" "),
        );
        return result;
      }),
    [doing, gameRoot, language, afterWrite, state, onNotice, settings],
  );

  const disconnect = useCallback(
    () =>
      doing("disconnect", async () => {
        const result = await disconnectAstralReshade({ gameRoot });
        await afterWrite();
        onNotice?.(
          (result?.targets || []).some(
            (item) => item.action === "removed" || item.action === "installed",
          )
            ? tr("Astral ReShade отключён.")
            : tr("Отключать нечего: Astral ReShade не подключён."),
        );
        return result;
      }),
    [doing, gameRoot, afterWrite, onNotice],
  );

  /* DLSS 5: установка и снятие пакета, как в прежней вкладке; признак — ещё и в файл настроек, чтобы его видела панель. */
  const setDlss = useCallback(
    async (enabled) => {
      const result = await ctrl.run(
        enabled ? "dlss" : "dlss-off",
        ctrl.projectFor({ dlss: enabled }),
      );
      if (!result) return false;
      await patchSettings({ dlss: { enabled } });
      await reload();
      onNotice?.(enabled ? tr("DLSS 5 установлен.") : tr("DLSS 5 убран."));
      return true;
    },
    [ctrl, patchSettings, reload, onNotice],
  );

  return {
    ctrl,
    bridge,
    loaded: Boolean(bridge && state && extra && filed),
    files: extra?.files ?? null,
    stale: extra?.stale === true,
    gameRunning,
    liveWorks: extra?.liveWorks ?? null,
    settings,
    settingsStatus,
    places,
    connected,
    busy: own || ctrl.busy,
    connect,
    disconnect,
    setDlss,
    patchSettings,
  };
}
