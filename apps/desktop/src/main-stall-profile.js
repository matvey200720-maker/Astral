/*
 * Профиль замершего главного потока и доверие к нему (03.12.2026). Модуль потока-наблюдателя
 * (`main-stall-sampler-worker.js`): главный процесс его на старте не грузит.
 *
 * Чему в стеке верить. Команды инспектора доходят до главного потока, только когда он исполняет JS: если поток
 * стоял в машинном вызове или ему не давали процессор, профиль начинается после замирания и показывает то, что шло
 * следом, — в отчётах верхним кадром оказывались сам такт сторожа и отправка прошлых отчётов. Поэтому к стеку
 * прикладываются сведения о замере, а кадр, который местом замирания назвать нельзя, так и помечается.
 */

/*
 * Самый тяжёлый стек профиля: лист с наибольшим собственным временем и
 * цепочка его вызовов. Служебные узлы (простой, машинный код) — только если
 * ничего другого нет. Рядом — длина замера и доли служебных узлов: по ним
 * видно, был ли поток в JS вообще (`stackTrust`). Имена служебных узлов —
 * данные профиля V8, от закрытия нашего кода они не зависят.
 */
const SERVICE = new Set(["(idle)", "(program)", "(root)"]);

export function heaviestStack(profile, depth = 14) {
  const nodes = new Map((profile?.nodes || []).map((node) => [node.id, node]));
  const parent = new Map();
  for (const node of nodes.values()) for (const child of node.children || []) parent.set(child, node.id);
  const self = new Map();
  const samples = profile?.samples || [];
  const deltas = profile?.timeDeltas || [];
  for (let index = 0; index < samples.length; index += 1) self.set(samples[index], (self.get(samples[index]) || 0) + (deltas[index] || 0));
  const total = [...self.values()].reduce((sum, value) => sum + value, 0);
  const ranked = [...self].filter(([id]) => nodes.has(id)).sort((a, b) => b[1] - a[1]);
  const shareOf = (name) => {
    if (!total) return 0;
    let sum = 0;
    for (const [id, value] of ranked) if (nodes.get(id).callFrame.functionName === name) sum += value;
    return sum / total;
  };
  /* `timeDeltas` — микросекунды. */
  const measured = { sampledMs: Math.round(total / 1000), program: shareOf("(program)"), idle: shareOf("(idle)"), gc: shareOf("(garbage collector)") };
  const pick = ranked.find(([id]) => !SERVICE.has(nodes.get(id).callFrame.functionName)) || ranked[0];
  if (!pick) return { top: "нет данных", text: "", share: 0, ...measured };
  const frameOf = (node) => {
    const { functionName, url, lineNumber } = node.callFrame;
    const where = url ? `${String(url).split(/[\\/]/).slice(-2).join("/")}:${lineNumber + 1}` : "";
    return `${functionName || "(анонимная)"}${where ? ` ${where}` : ""}`;
  };
  const lines = [];
  for (let id = pick[0], step = 0; id !== undefined && step < depth; id = parent.get(id), step += 1) {
    const node = nodes.get(id);
    if (!node || node.callFrame.functionName === "(root)") break;
    lines.push(frameOf(node));
  }
  return { top: lines[0] || "нет данных", text: lines.join("\n"), share: total ? pick[1] / total : 0, ...measured };
}

/* Доля замера вне JS, с которой кадр местом замирания уже не называется. */
const OUTSIDE_JS_SHARE = 0.5;

const percent = (part) => `${Math.round((Number(part) || 0) * 100)} %`;
const commaSeconds = (ms) => `${((Number(ms) || 0) / 1000).toFixed(1).replace(".", ",")} с`;

/**
 * Можно ли назвать верхний кадр стека местом замирания.
 *
 * `note` — одна строка сведений о замере: длина, доля выбранного кадра, доли
 * служебных узлов, задержка от решения «снимаю» до ответа `Profiler.start`.
 * Числа в ней пишутся всегда в одном виде, так что отпечаток группы отчётов
 * (он заменяет цифры знаком) от них не зависит. `doubt` — почему кадр местом
 * назвать нельзя, или пустая строка:
 *  - отметка сдвинулась до старта профиля: поток уже ожил, в профиле — код
 *    после замирания;
 *  - на время вне JS (`(program)`, `(idle)`) пришлась половина замера или
 *    больше: поток стоял в машинном коде, а кадр — случайный сосед. Малая доля
 *    самого кадра при занятом JS сомнением не считается (работа размазана по
 *    многим функциям), она видна числом.
 * Большая задержка старта при несдвинутой отметке сомнением не считается, но
 * видна в `note`: поток был в машинном вызове, кадр — то, что шло за ним.
 * У стека без сведений о замере обе строки пустые.
 */
export function stackTrust(stack) {
  if (!stack || !Number.isFinite(stack.sampledMs)) return { note: "", doubt: "" };
  const parts = [
    `замер ${commaSeconds(stack.sampledMs)}`,
    `кадр ${percent(stack.share)}`,
    `(program) ${percent(stack.program)}`,
    `(idle) ${percent(stack.idle)}`,
    `(garbage collector) ${percent(stack.gc)}`,
  ];
  if (Number.isFinite(stack.startDelayMs)) parts.push(`старт профиля +${Math.max(0, Math.round(stack.startDelayMs))} мс`);
  const outside = (Number(stack.program) || 0) + (Number(stack.idle) || 0);
  let doubt = "";
  if (stack.afterThaw) doubt = "профиль начат после разморозки";
  else if (!(stack.sampledMs > 0)) doubt = "профиль пуст";
  else if (outside >= OUTSIDE_JS_SHARE) doubt = "поток вне JS";
  return { note: parts.join("; "), doubt };
}

/** Строка журнала человека о замирании: `lead` — «Главный поток стоит 2,1 с». Кадр под сомнением местом не назван. */
export function stallJournalLine(lead, stack) {
  const { note, doubt } = stackTrust(stack);
  const tail = note ? `; ${note}` : "";
  if (doubt) return `${lead}; место неизвестно: ${doubt}${tail}; рядом: ${stack.top}`;
  return `${lead}; занят: ${stack.top}${tail || ` (${Math.round(stack.share * 100)}% замера)`}`;
}

/**
 * Один профиль главного потока для наблюдателя. `post(method, params)` — команда инспектора, `readMark()` — отметка
 * сторожа в общей памяти, `mark` — отметка, при которой решено снимать. Профиль снимается, пока отметка та же (поток
 * стоит), и не дольше `sampleMs`: как только он ожил, снимать уже нечего. К стеку добавляются `startDelayMs` (сколько
 * ждали ответа на старт профиля: главный поток отвечает, только когда исполняет JS) и `afterThaw` (отметка сдвинулась
 * раньше, чем профиль начался).
 */
export async function takeStallProfile({ post, readMark, sleep, sampleMs, pollMs = 50, clock = Date.now, mark = readMark() }) {
  const decidedAt = clock();
  await post("Profiler.enable");
  await post("Profiler.setSamplingInterval", { interval: 2000 });
  await post("Profiler.start");
  const startedAt = clock();
  const afterThaw = readMark() !== mark;
  const until = startedAt + sampleMs;
  while (clock() < until && readMark() === mark) await sleep(pollMs);
  const { profile } = await post("Profiler.stop");
  await Promise.resolve(post("Profiler.disable")).catch(() => {});
  return { ...heaviestStack(profile), startDelayMs: startedAt - decidedAt, afterThaw };
}
