/*
 * «Интерьеры серверов»: что не установится — под кнопкой «Установить», до нажатия. Кнопка «Не установится: N» открывает тот же перечень, что отчёт установки;
 * отказ установки показывается словами. Считается после паузы в правках и по одному за раз (`server-interiors-install-plan.js`); без правок, без папки игры
 * и вне Astral Desktop плана нет. Разрешения (правки типов, свои объекты) нужны и без правок: один запрос с пустой работой на открытие редактора,
 * после первого кадра. Ничего в игру не пишется.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { SERVER_INTERIORS_CONTRACT } from "@modovik/climb-contract/recolor/server-interiors/project";
import { hasDesktopBridge } from "../../../api.js";
import Button from "../../../components/ui/Button.jsx";
import Dialog from "../../../components/ui/Dialog.jsx";
import { Info, Warning } from "../../../components/ui/icons.jsx";
import { tr, useTr, useUiLanguage } from "../../../locales/ui.js";
import { fill } from "../project-interiors-editor/project-interiors-text.js";
import { ReportEntries } from "./ServerInstallReport.jsx";
import {
  PLAN_PAUSE_MS,
  forgetPlanPolicy,
  rememberPlanPolicy,
  requestServerPlan,
} from "./server-interiors-install-plan.js";
import { rememberGlossRefusals } from "./server-interiors-gloss-refusals.js";
import {
  adjustedTotal,
  buildInstallReport,
  notInstalledTotal,
  shownOnlyTotal,
} from "./server-interiors-install-report.js";

/* Ответ плана, посчитанный по работе окна; пустая подпись — плана быть не должно. */
function usePlanAnswer(project, gameRoot) {
  const wanted =
    hasDesktopBridge() &&
    Boolean(gameRoot) &&
    !SERVER_INTERIORS_CONTRACT.isStock(project);
  const signature = wanted
    ? `${gameRoot}\n${SERVER_INTERIORS_CONTRACT.signature(project)}`
    : "";
  /* Ответ держится вместе с отпечатком работы, по которой посчитан: после новой правки он не показывается. */
  const [counted, setCounted] = useState({ signature: "", answer: null });
  const latest = useRef(null);
  latest.current = { signature, project, gameRoot };
  const running = useRef(false);
  const pending = useRef(false);
  /* Идёт ли пауза после последней правки: пока идёт, прежний план своим концом новый не запускает. */
  const pause = useRef(null);
  const alive = useRef(true);

  const run = useCallback(async () => {
    /* Один за раз: пока считается прежний, новый ждёт его конца. */
    if (running.current) {
      pending.current = true;
      return;
    }
    const asked = latest.current;
    if (!asked.signature) return;
    running.current = true;
    const started = performance.now();
    let next = null;
    try {
      next = await requestServerPlan(asked);
      if (import.meta.env?.DEV)
        window.__astralServerPlan = {
          ms: Math.round(performance.now() - started),
          answer: next,
          asked: Object.keys(asked.project.interiors),
        };
    } catch (error) {
      /* План — подсказка: его сбой не мешает редактору, причину скажет сама установка. */
      console.warn("server interiors dry plan failed", error);
    }
    running.current = false;
    if (!alive.current) return;
    if (latest.current.signature) {
      setCounted({ signature: asked.signature, answer: next });
      if (next) rememberPlanPolicy(next);
      /* Что план назвал листами без блеска — орган вещи скажет это сразу. */
      if (next?.ok) rememberGlossRefusals(next);
    }
    if (pending.current) {
      pending.current = false;
      if (!pause.current) void run();
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      forgetPlanPolicy();
    };
  }, []);

  /* Разрешения держатся, пока редактор открыт: без правок гаснет только перечень. */
  useEffect(() => {
    if (!signature) {
      setCounted({ signature: "", answer: null });
      return undefined;
    }
    pause.current = window.setTimeout(() => {
      pause.current = null;
      void run();
    }, PLAN_PAUSE_MS);
    return () => {
      window.clearTimeout(pause.current);
      pause.current = null;
    };
  }, [signature, run]);

  return signature && counted.signature === signature ? counted.answer : null;
}

/*
 * Разрешения без правок: без них у GTA 5 RP «Модели» скрыты и первый объект поставить нечем. Один запрос на открытие, после первого кадра; из ответа берутся
 * только разрешения. Отказ и ошибка — как «без ответа» (всё выключено), молча.
 */
function usePolicyOnOpen(gameRoot, shown) {
  const asked = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (asked.current || !shown || !gameRoot || !hasDesktopBridge()) return;
    asked.current = true;
    const started = performance.now();
    requestServerPlan({
      project: SERVER_INTERIORS_CONTRACT.create(),
      gameRoot,
    })
      .then((answer) => {
        if (import.meta.env?.DEV)
          window.__astralServerPolicy = {
            ms: Math.round(performance.now() - started),
            answer,
          };
        if (answer?.ok && alive.current) rememberPlanPolicy(answer);
      })
      .catch(() => {});
  }, [gameRoot, shown]);
}

const refusalText = ({ template, args = [] }) => fill(tr(template), ...args);

const refusalLists = (refusal) => ({
  skipped: Array.isArray(refusal.skipped) ? refusal.skipped : [],
  unexpressed: Array.isArray(refusal.unexpressed) ? refusal.unexpressed : [],
});

/* Отказ и поправка различаются словами: поправленное в игру встанет. */
function buttonText(refusal, total, adjusted, shown) {
  if (refusal) return tr("Не установится");
  if (!total && !adjusted) return fill(tr("Только в окне: {0}"), shown);
  if (!total) return fill(tr("Установится с поправкой: {0}"), adjusted);
  const text = fill(tr("Не установится: {0}"), total);
  return adjusted
    ? `${text} · ${fill(tr("с поправкой: {0}"), adjusted)}`
    : text;
}

/**
 * `editor` — общий редактор перекраски: работа (`project`) и папка игры (`gameRoot`); `shown` — первый кадр показан. Ответ: `button` — строка-кнопка для начала колонки (или `null`),
 * `dialog` — перечень.
 */
export function useServerInstallPlan(editor, { shown = false } = {}) {
  useTr();
  usePolicyOnOpen(editor.gameRoot, shown);
  const language = useUiLanguage();
  const answer = usePlanAnswer(editor.project, editor.gameRoot);
  const [open, setOpen] = useState(false);
  const refusal = answer?.ok === false ? answer.refusal : null;
  const report = answer?.ok && !answer.empty ? buildInstallReport(answer) : [];
  /* Причины отказа «правки не коснулись ни одного файла»: какой лист не нашёлся, чей файл чужой. */
  const refusalReport = refusal
    ? buildInstallReport(refusalLists(refusal))
    : [];
  const total = notInstalledTotal(report);
  const adjusted = adjustedTotal(report);
  const shownOnly = shownOnlyTotal(report);
  const blocked = Boolean(refusal) || total > 0;
  const visible = blocked || adjusted > 0 || shownOnly > 0;
  useEffect(() => {
    if (!visible) setOpen(false);
  }, [visible]);

  return {
    /* Подложка — липкая и непрозрачная, кнопка внутри обычная: без неё прокрученные органы колонки просвечивали сквозь слова. */
    button: visible ? (
      <div className="server-interiors-plan-bar">
        <Button
          variant="ghost"
          size="sm"
          block
          icon={blocked ? <Warning /> : <Info />}
          className="server-interiors-plan"
          title={refusal ? refusalText(refusal) : undefined}
          onClick={() => setOpen(true)}
        >
          {buttonText(refusal, total, adjusted, shownOnly)}
        </Button>
      </div>
    ) : null,
    dialog:
      open && visible ? (
        <Dialog
          title={tr(blocked ? "Что не установится" : "Что изменится")}
          closeLabel={tr("Закрыть")}
          onClose={() => setOpen(false)}
          size="md"
          bodyClassName="server-interiors-report"
        >
          {refusal ? (
            <>
              <p>{refusalText(refusal)}</p>
              {refusalReport.length ? (
                <ReportEntries
                  report={refusalReport}
                  language={language}
                  project={editor.project}
                  planned
                />
              ) : null}
            </>
          ) : (
            <ReportEntries
              report={report}
              language={language}
              project={editor.project}
              planned
            />
          )}
        </Dialog>
      ) : null,
  };
}
