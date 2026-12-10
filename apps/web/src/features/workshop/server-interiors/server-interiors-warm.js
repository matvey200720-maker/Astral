/*
 * «Интерьеры серверов»: прогрев при входе в раздел (08.12.2026, слово владельца «чтобы всё быстро загружалось»). Полка проекта на экране — ясное
 * намерение: через `WARM_AFTER_MS` окно просит главный процесс заранее скачать новые версии наборов этого проекта, которые уже лежат на диске
 * (`server-interiors/remote-source.js`, `warmUpdates`: в полосе прогрева, целым сверенным tar, до 1 ГиБ за запуск). Перед просьбой — тот же сторож,
 * что у прогрева петель FX (`live-loop/loop-warm.js`): идёт игра, пишутся «Загрузки» или окно не на виду — не просим, попробуем на следующем входе.
 * Один раз за сеанс окна на проект; наведение на плитку набора ничего не качает: наборы весят 25–283 МБ, а по наведению греется только мелкое.
 */
import { ATTENTION_PASSIVE, getAttention } from "../../../attention.js";
import { serverInteriorsPack, workshopWarmBlocked } from "../../../api.js";
import { prewarmAllowed } from "../../../components/ui/idle-gate.js";
import { shellHoldReason } from "../../hibernation/useShellHibernation.js";
import { workshopInstallsWriting } from "../install-queue/queue.js";

export const WARM_AFTER_MS = 2500;
const asked = new Set();

/** Сторож прогрева: `null` — можно, иначе причина (как `createWarmGate` петель FX). */
export async function serverInteriorsWarmBlocked({
  held = () => Boolean(shellHoldReason() || workshopInstallsWriting()),
  allowed = () => prewarmAllowed() && getAttention() !== ATTENTION_PASSIVE,
  game = workshopWarmBlocked,
} = {}) {
  if (held()) return "downloads";
  if (!allowed()) return "window";
  return (await game()) ? "game" : null;
}

/** Через `WARM_AFTER_MS` после входа на полку проекта — просьба прогреть. Ответ — снять ожидание (ушёл с полки раньше). */
export function scheduleServerInteriorsWarm(
  project,
  {
    blocked = serverInteriorsWarmBlocked,
    send = serverInteriorsPack,
    setTimer = setTimeout,
    clearTimer = clearTimeout,
  } = {},
) {
  if (!project || asked.has(project)) return () => {};
  let stopped = false;
  const timer = setTimer(async () => {
    if (stopped || asked.has(project)) return;
    const reason = await Promise.resolve()
      .then(() => blocked())
      .catch(() => "error");
    if (stopped || reason !== null || asked.has(project)) return;
    asked.add(project);
    Promise.resolve()
      .then(() => send({ project, action: "warm" }))
      .catch(() => asked.delete(project));
  }, WARM_AFTER_MS);
  return () => {
    stopped = true;
    clearTimer(timer);
  };
}

/** Забыть, о каких проектах уже просили (тесты). */
export function forgetServerInteriorsWarm() {
  asked.clear();
}
