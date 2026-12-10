/*
 * Поток-наблюдатель (`main-stall-sampler.js`): при замирании главного потока
 * снимает его профиль через инспектор и дописывает в журнал Astral самый
 * тяжёлый стек. Пишет сам — главный поток в этот момент стоит, а Windows
 * может закрыть окно раньше, чем он оживёт.
 */

import fs from "node:fs";
import inspector from "node:inspector";
import { parentPort, workerData } from "node:worker_threads";
import { createScrubber } from "./app-log.js";
import { stackTrust, stallJournalLine, takeStallProfile } from "./main-stall-profile.js";

const { shared, stallMs, sampleMs, userData, logFile } = workerData;
const exitGraceMs = workerData.exitGraceMs ?? 3000;
const flags = new Int32Array(shared, 0, 4);
const times = new Float64Array(shared, 16, 1);
const scrub = createScrubber({ extraPaths: userData ? [userData] : [] });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/* Опрос главного потока раз в 50 мс: замирание около порога в 2 с не проскакивает между опросами. */
const POLL_MS = 50;
const seconds = (ms) => `${(ms / 1000).toFixed(1).replace(".", ",")} с`;

/* Сеанс инспектора заводится первой командой: его подключение входит в задержку старта профиля. */
let session = null;
const post = (method, params = {}) =>
  new Promise((resolve, reject) => {
    if (!session) {
      session = new inspector.Session();
      session.connectToMainThread();
    }
    session.post(method, params, (error, result) => (error ? reject(error) : resolve(result)));
  });

/* Профиль снимается, пока поток стоит, и не дольше: как только он ожил (отметка
   времени сдвинулась), снимать уже нечего — иначе стек был бы тем, что он делал
   после разморозки. Ожил раньше, чем профиль начался, — стек так и помечен. */
const sample = (mark) => takeStallProfile({ post, readMark: () => times[0], sleep, sampleMs, pollMs: POLL_MS, mark });

function write(entry) {
  try {
    fs.appendFileSync(logFile, `${JSON.stringify({ t: new Date().toISOString(), ...entry })}\n`, "utf8");
  } catch {
    /* Журнал — удобство: отказ диска наблюдателя не останавливает. */
  }
}

/* `Atomics.waitAsync` цикл событий потока не держит: без таймера поток,
   дождавшись простоя, просто завершался бы — и наблюдателя больше не было.
   Таймер раз в минуту — единственная цена ожидания. */
setInterval(() => {}, 60_000);

async function waitArmed() {
  while (Atomics.load(flags, 0) === 0) {
    const waited = Atomics.waitAsync(flags, 0, 0);
    if (waited.async) await waited.value;
  }
}

/* Выход (`quitting` в `main-stall-sampler.js`): главный поток больше не тактует, и это не замирание. Дольше
   `exitGraceMs` — процесс держит чужая работа (поток посреди машинного вызова, запрос пула libuv): строка в журнал
   один раз и, если записи на диск нет, процесс завершается сразу — Node ждал бы эту работу до конца. */
let exitNoted = false;
function finishExit(lag) {
  const kill = Atomics.load(flags, 2) === 1;
  if (!exitNoted) {
    exitNoted = true;
    write({
      level: "warn",
      source: "app",
      message: kill
        ? `Выход: процесс ждал фоновую работу ${seconds(lag)} (поток в машинном коде) — завершён сразу`
        : `Выход: процесс ждёт фоновую работу ${seconds(lag)}; идёт операция — не прерываю`,
    });
  }
  if (kill) process.kill(process.pid, "SIGKILL");
}

/* Метка замирания — отметка, после которой главный поток замолчал: один профиль на метку, и она же едет в
   сообщении, чтобы отчёт о стопе взял стек своего замирания, а не прошлого. Сторож на паузе (системное окно) —
   флаг снят, наблюдатель ждёт взвода и ничего не снимает. */
let sampledMark = null;
for (;;) {
  await waitArmed();
  await sleep(POLL_MS);
  const mark = times[0];
  const lag = Date.now() - mark;
  if (Atomics.load(flags, 0) === 0 || lag < stallMs) continue;
  if (Atomics.load(flags, 1) === 1) {
    if (lag >= exitGraceMs) finishExit(lag);
    continue;
  }
  if (sampledMark === mark) continue;
  sampledMark = mark;
  try {
    const stack = await Promise.race([sample(mark), sleep(sampleMs + 8000).then(() => null)]);
    /* Пока снимался профиль, поток мог ожить: тогда «стоит» — сколько стоял
       к началу замера, а не 0 с (в журнале 19.10 было «стоит 0,0 с»). */
    const now = Math.max(lag, Date.now() - times[0]);
    if (!stack) {
      write({ level: "warn", source: "main", message: `Главный поток стоит ${seconds(now)}; профиль снять не удалось (поток в машинном коде)` });
      parentPort?.postMessage({ type: "stall", ms: now, mark, failed: true });
      continue;
    }
    write({
      level: "warn",
      source: "main",
      message: scrub(stallJournalLine(`Главный поток стоит ${seconds(now)}`, stack), 500),
      detail: scrub(stack.text, 2000),
    });
    /* С цифрами замера — строка о доверии стеку (`note`) и причина сомнения (`doubt`): главный процесс кладёт их в отчёт как есть. */
    parentPort?.postMessage({ ...stack, ...stackTrust(stack), type: "stall", ms: now, mark, top: scrub(stack.top, 200), text: scrub(stack.text, 2000) });
  } catch (error) {
    write({ level: "warn", source: "main", message: `Главный поток стоит ${seconds(lag)}; профиль не снят: ${String(error?.message || error).slice(0, 160)}` });
    parentPort?.postMessage({ type: "stall", ms: lag, mark, failed: true });
  }
}
