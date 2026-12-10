/*
 * «Интерьеры серверов»: ворота перед редактором (27.11.2026). Человек файлы не выбирает — набор интерьера приходит с сервера по аккаунту
 * (главный процесс: право → файлы → кэш на диске). Пока набор едет, здесь ход загрузки; не приехал — понятная строка причины и «Загрузить ещё раз»,
 * не пустой экран. Готов — открывается редактор. Отказы (`CHANNEL_DENIED`, нет набора, сеть, хэш, диск, распаковка) — на шести языках.
 * Пояснений под ходом загрузки и отказом нет (слово владельца 01.12.2026): ворота не редактор, и что правок отсюда в игру нет, видно по ним самим.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { hasDesktopBridge, serverInteriorsPack } from "../../../api.js";
import EditorShell from "../../../components/ui/EditorShell.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import Button from "../../../components/ui/Button.jsx";
import { currentUiLanguage, tr, useTr } from "../../../locales/ui.js";
import { fill } from "../project-interiors-editor/project-interiors-text.js";

const POLL_MS = 500;

const REFUSALS = {
  CHANNEL_DENIED: "Интерьеры серверов доступны в закрытой сборке",
  NO_ACCESS:
    "Не удалось подтвердить доступ к закрытой сборке: войдите в Astral с вашим кодом",
  NOT_FOUND: "Набора этого интерьера нет на сервере",
  BUSY: "Сервер занят: подождите несколько секунд и загрузите ещё раз",
  NO_NETWORK:
    "Нет связи с сервером Astral: проверьте подключение и загрузите ещё раз",
  SERVER: "Сервер не смог отдать интерьер: загрузите ещё раз позже",
  HASH: "Набор не прошёл проверку подписи и не сохранён: загрузите ещё раз",
  DISK: "На диске не хватает места для интерьера",
  UNPACK: "Набор интерьера не раскрылся: загрузите ещё раз",
};

/** Слова отказа по коду главного процесса; незнакомый код — общая строка. */
export const refusalText = (code) =>
  tr(REFUSALS[code] || "Не удалось загрузить интерьер");

/* До десяти мегабайт — с десятыми; знак дроби — по языку окна. */
const megabytes = (bytes) => {
  const digits = bytes >= 10 * 1048576 ? 0 : 1;
  return (bytes / 1048576).toLocaleString(currentUiLanguage(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
};

/**
 * Наборы интерьера (или карточки из нескольких записей — они качаются одним ходом): `{ status: "loading" | "ready" | "error" | "web", received, total, phase, error, retry }`.
 * Ход — сумма по наборам; готово, когда готовы все; отказ любого — отказ сразу, не дожидаясь остальных.
 */
export function useServerInteriorPacks(project, packs) {
  const [state, setState] = useState({
    status: "loading",
    received: 0,
    total: 0,
    phase: "grant",
    error: null,
  });
  const [tick, setTick] = useState(0);
  const token = useRef(0);
  /* Строкой, чтобы массив из родителя не пересоздавал загрузку на каждом кадре. */
  const names = packs.join(",");

  useEffect(() => {
    const list = names.split(",").filter(Boolean);
    const mine = (token.current += 1);
    const live = () => token.current === mine;
    if (!hasDesktopBridge()) {
      setState({
        status: "web",
        received: 0,
        total: 0,
        phase: "",
        error: null,
      });
      return undefined;
    }
    setState({
      status: "loading",
      received: 0,
      total: 0,
      phase: "grant",
      error: null,
    });
    let timer = 0;
    const poll = async () => {
      try {
        const seen = await Promise.all(
          list.map((pack) =>
            serverInteriorsPack({ project, pack, action: "status" }).catch(() => null),
          ),
        );
        const active = seen.filter((item) => item?.phase && item.phase !== "idle");
        if (live() && active.length)
          setState((now) =>
            now.status === "loading"
              ? {
                  ...now,
                  received: active.reduce((sum, item) => sum + (item.received || 0), 0),
                  total: active.reduce((sum, item) => sum + (item.total || 0), 0),
                  phase: active.some((item) => item.phase === "download") ? "download" : active[0].phase,
                }
              : now,
          );
      } catch {
        /* ход загрузки — удобство, не условие */
      }
      if (live()) timer = setTimeout(poll, POLL_MS);
    };
    timer = setTimeout(poll, POLL_MS);
    let left = list.length;
    let failed = false;
    for (const pack of list)
      (async () => {
        let answer;
        try {
          answer = await serverInteriorsPack({ project, pack, action: "ensure" });
        } catch {
          answer = { ok: false, error: { code: "SERVER", retryAfterSec: 0 } };
        }
        if (!live() || failed) return;
        if (!answer?.ok) {
          failed = true;
          clearTimeout(timer);
          token.current += 1;
          setState({
            status: "error",
            received: 0,
            total: 0,
            phase: "error",
            error: answer?.error || { code: "SERVER" },
          });
          return;
        }
        left -= 1;
        if (left > 0) return;
        clearTimeout(timer);
        token.current += 1;
        setState({
          status: "ready",
          received: 0,
          total: 0,
          phase: "ready",
          error: null,
        });
      })();
    return () => {
      clearTimeout(timer);
      if (token.current === mine) {
        /* Уход с экрана загрузку не отменяет: набор доезжает в фоне, следующий заход присоединяется к той же загрузке (отмена гонялась с повторным заходом и показывала отказ). */
        token.current += 1;
      }
    };
  }, [project, names, tick]);

  const retry = useCallback(() => setTick((value) => value + 1), []);
  return { ...state, retry };
}

/** Набор одного интерьера: то же, что `useServerInteriorPacks` для одного пака. */
export const useServerInteriorPack = (project, pack) => useServerInteriorPacks(project, [pack]);

export default function ServerInteriorPackGate({ interior, interiors = null, title = null, onExit, children }) {
  useTr();
  /* Карточка из нескольких записей: наборы всех записей качаются одним ходом (`interiors`), название — карточки. */
  const pack = useServerInteriorPacks(
    interior.project,
    (interiors || [interior]).map((item) => item.pack),
  );
  if (pack.status === "ready" || pack.status === "web") return children;
  const loading = pack.status === "loading";
  const downloading = loading && pack.phase === "download" && pack.total > 0;
  return (
    <EditorShell
      className="fx-editor server-interiors-gate"
      bodyClassName="server-interiors-single"
      onBack={onExit}
      backLabel={tr("Назад к интерьерам")}
      title={tr(title || interior.title)}
    >
      <div
        className="server-interiors-gate-body"
        data-server-interior-pack={pack.status}
      >
        {loading ? (
          <EmptyState
            size="panel"
            title={tr("Загружаю интерьер…")}
            text={
              downloading
                ? fill(
                    tr("{0} из {1} МБ"),
                    megabytes(pack.received),
                    megabytes(pack.total),
                  )
                : tr("Готовлю интерьер…")
            }
          >
            {downloading && (
              <progress
                className="server-interiors-progress"
                max={pack.total}
                value={pack.received}
                aria-label={tr("Загружаю интерьер…")}
              />
            )}
          </EmptyState>
        ) : (
          <EmptyState
            size="panel"
            title={tr("Интерьер не загрузился")}
            text={refusalText(pack.error?.code)}
            actions={
              pack.error?.code === "CHANNEL_DENIED" ? null : (
                <Button onClick={pack.retry}>{tr("Загрузить ещё раз")}</Button>
              )
            }
          />
        )}
      </div>
    </EditorShell>
  );
}
