/*
 * Что стоит в игре и что нажато на странице «Удаление объектов»: те же очередь, статусы частей и отмена нажатий, что были у «Карточек»
 * мастерской (`OptimizerPage.jsx`) — переехал только вид. Включил пункт — он встаёт в очередь установки и уходит в игру, выключил —
 * снимается тем же путём; нажатия одной карточки копятся в её ждущей работе (`optimizer-sync.js`).
 *
 * Шаг — `{ card, on, parts }`: часть списка всегда ставится работой своей карточки (`optimizationCardOf`). Нажатие — один или несколько
 * шагов (группа и «Выключить всё» — по шагу на карточку), и отмена Ctrl+Z возвращает всё нажатие разом.
 */
import { useCallback, useMemo, useState } from "react";
import { localizedText } from "@modovik/optimizer";
import {
  OPTIMIZATION_CARDS,
  optimizationCardOf,
} from "@modovik/optimizer/cards.js";
import { OPTIMIZATION_RECORD_KEYS } from "@modovik/optimizer/layer-ids.js";
import { hasDesktopBridge, optimizationLayersSupported } from "../../../api.js";
import useHistoryKeys from "../../../hooks/useHistoryKeys.js";
import { useUiLanguage } from "../../../locales/ui.js";
import { failureWords } from "../../../utils/installFailure.js";
import {
  fillCopy,
  optimizerCopyFor,
} from "../../../components/desktop/workshop/optimizer/optimizer-copy.js";
import { readAppliedOptimizer } from "../../../components/desktop/workshop/optimizer/optimizer-storage.js";
import {
  cardJobs,
  layerTarget,
  profileTarget,
  toggleOptimizationParts,
} from "../../../components/desktop/workshop/optimizer/optimizer-sync.js";
import {
  partStatus,
  usePartFailures,
} from "../../../components/desktop/workshop/optimizer/optimizer-part-status.js";
import { useWorkshopInstalls } from "../../workshop/install-queue/index.js";
import { useInstallRecords } from "../../workshop/useInstallRecord.js";
import { OBJECT_PARTS } from "./objects-groups.js";

const HISTORY_LIMIT = 50;
const LOCALES = ["ru", "uk", "en", "de", "pl", "fr"];

/* Отказ словами очереди; «игра запущена» — словами раздела: переключить снова. */
function failureText(message, copy) {
  const running = failureWords({ kind: "game-running" }, "ru").reason;
  return String(message || "").startsWith(running)
    ? copy.gameRunning
    : String(message || "");
}

/** Части списка по карточкам: `Map<карточка, части>` в порядке списка. */
export function partsByCard(parts) {
  const map = new Map();
  for (const part of parts) {
    const card = optimizationCardOf(part.id);
    if (card) map.set(card, [...(map.get(card) || []), part]);
  }
  return map;
}

export function useObjectsModel({ onNotice }) {
  const language = useUiLanguage();
  const locale = LOCALES.includes(language) ? language : "ru";
  const copy = optimizerCopyFor(locale);
  const supported = hasDesktopBridge() && optimizationLayersSupported();
  const queue = useWorkshopInstalls();
  /* Записи слоёв — подписка: снятие из «Библиотеки» видно сразу. */
  const records = useInstallRecords(OPTIMIZATION_RECORD_KEYS);
  const failures = usePartFailures();
  /* Шаги истории — нажатия: `{ steps: [{ id, on, parts }] }`. */
  const [history, setHistory] = useState({ past: [], future: [] });

  const isOn = useMemo(() => {
    /* Снимок профиля переписывает работа очереди — перечитывается с ней. */
    const target = new Set(
      profileTarget(queue, readAppliedOptimizer()).enabled,
    );
    return (part) =>
      part.kind === "tweak" ? target.has(part.id) : layerTarget(queue, part.id);
    // `records` — сигнал: записи слоёв читаются из хранилища внутри.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, records]);

  /* Что с частью: ставится, ждёт или не встала — по работам её карточки. */
  const statusOf = (part) => {
    const status = partStatus(
      cardJobs(queue, optimizationCardOf(part.id).id),
      part,
      failures,
    );
    return status.failure
      ? { ...status, failure: failureText(status.failure, copy) }
      : status;
  };

  const inGame = OBJECT_PARTS.filter(isOn).length;
  const total = OBJECT_PARTS.length;

  /* `from` — откуда нажатие: правка, отмена или возврат. Нажатие меняет желаемое сразу, очередь его догоняет; шаг истории помнит
     ровно те части, что поменялись. `label` — как называть нажатое в уведомлении («Мусор на асфальте», «Транспорт»). */
  const press = useCallback(
    (steps, { label = "", from = "edit" } = {}) => {
      if (!supported || !steps.length) return;
      const applied = readAppliedOptimizer();
      const recorded = [];
      for (const step of steps) {
        const title = localizedText(step.card.title, locale);
        const { changed, done } = toggleOptimizationParts({
          card: step.card,
          on: step.on,
          parts: step.parts,
          applied,
          title,
          editor: copy.editor,
          locale,
        });
        if (changed.length)
          recorded.push({ id: step.card.id, on: step.on, parts: changed });
        void done?.then((result) => {
          if (result.cancelled) return;
          const name = label || title;
          if (!result.ok) {
            onNotice?.(
              fillCopy(copy.failed, {
                title: name,
                reason: failureText(result.message, copy),
              }),
              "error",
            );
            return;
          }
          onNotice?.(
            fillCopy(step.on ? copy.doneOn : copy.doneOff, { title: name }),
            "success",
          );
        });
      }
      setHistory((current) => {
        if (from === "undo")
          return {
            past: current.past.slice(0, -1),
            future: [
              ...current.future,
              {
                steps: steps.map(({ card, on, parts }) => ({
                  id: card.id,
                  on: !on,
                  parts,
                })),
              },
            ],
          };
        if (from === "redo")
          return {
            past: [
              ...current.past,
              {
                steps: steps.map(({ card, on, parts }) => ({
                  id: card.id,
                  on,
                  parts,
                })),
              },
            ],
            future: current.future.slice(0, -1),
          };
        if (!recorded.length) return current;
        return {
          past: [...current.past.slice(1 - HISTORY_LIMIT), { steps: recorded }],
          future: [],
        };
      });
    },
    [copy, locale, onNotice, supported],
  );

  /* Группа или все части: по шагу на карточку. */
  const pressParts = (parts, on, label = "") =>
    press(
      [...partsByCard(parts)].map(([card, own]) => ({ card, on, parts: own })),
      { label },
    );

  const cardById = (id) => OPTIMIZATION_CARDS.find((card) => card.id === id);
  const replay = (entry, from) =>
    press(
      entry.steps.map((step) => ({
        card: cardById(step.id),
        on: step.on,
        parts: step.parts,
      })),
      { from },
    );
  const lastPast = history.past.at(-1);
  const lastFuture = history.future.at(-1);
  /* Отмена идёт против записи: нажатое снимается, снятое — возвращается. */
  const undo = () => {
    if (supported && lastPast)
      replay(
        { steps: lastPast.steps.map((step) => ({ ...step, on: !step.on })) },
        "undo",
      );
  };
  const redo = () => {
    if (supported && lastFuture) replay(lastFuture, "redo");
  };
  useHistoryKeys({ undo, redo }, { enabled: supported });

  /* «Выключить всё» — снимается всё, что стоит или вот-вот встанет. */
  const active = OBJECT_PARTS.filter(isOn);
  const offAll = () => pressParts(active, false, copy.offAll);

  return {
    locale,
    copy,
    supported,
    isOn,
    statusOf,
    inGame,
    total,
    press,
    pressParts,
    offAll,
    canOffAll: supported && active.length > 0,
    history: {
      canUndo: supported && Boolean(lastPast),
      canRedo: supported && Boolean(lastFuture),
      undo,
      redo,
    },
  };
}
