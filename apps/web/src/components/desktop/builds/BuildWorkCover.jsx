import { installedEditorState } from "../../../features/workshop/works/workshop-works.js";
import { readWorkCode } from "../../../features/workshop/works/work-transfer.js";
import { templateShape } from "../../../features/workshop/works/build-work-match.js";
import { buildCoverPlan, buildWorkCoverKey, matchBuildCoverKeys } from "../../../features/workshop/works/work-cover-keys.js";
import WorkCover from "../../../features/workshop/works/WorkCover.jsx";
import { useEffect, useMemo, useState } from "react";

const RETRYABLE = ["short-busy", "short-unavailable"];
const NO_KEYS = Object.freeze([]);

// Память файла общая для всех показов: готовые ответы (по коду) и чтения, которые ещё идут.
function createLedger(capacity) {
  const answers = new Map();
  const jobs = new Map();

  // Когда мест нет, уходит самая ранняя запись; обращение к ответу очерёдность не трогает.
  const save = (code, answer) => {
    if (!answers.has(code) && answers.size >= capacity) {
      const [oldest] = answers.keys();
      answers.delete(oldest);
    }
    answers.set(code, answer);
  };

  return {
    peek: (code) => (answers.has(code) ? answers.get(code) : undefined),
    clear() {
      answers.clear();
      jobs.clear();
    },
    fetch(code, reader) {
      if (answers.has(code)) return Promise.resolve(answers.get(code));
      if (jobs.has(code)) return jobs.get(code);
      const job = reader(code).then(({ answer, final }) => {
        if (jobs.get(code) === job) jobs.delete(code);
        if (final) save(code, answer);
        return answer;
      });
      jobs.set(code, job);
      return job;
    },
  };
}

const ledger = createLedger(30);

export const forgetDecodedCovers = () => {
  ledger.clear();
};

const asText = (raw) => (typeof raw === "string" ? raw : JSON.stringify(raw));

// Из ответа чтения берётся только первый шаблон; всё остальное — окончательное «ничего».
// `shape` — содержимое записи для сверки с живыми работами: у проекта студии id из кода каждый раз новый, по id работу не найти.
function distill(reply) {
  try {
    const first = reply?.templates?.[0];
    if (!first) return null;
    const { state, project } = first;
    const source = state || project;
    return { state: source ? asText(source) : null, shape: templateShape(first) };
  } catch {
    return null;
  }
}

// final = false у временных отказов сервера коротких кодов: такой ответ в память не идёт.
async function consult(code) {
  let reply;
  try {
    reply = await readWorkCode(code);
  } catch (failure) {
    return { answer: null, final: !RETRYABLE.includes(failure?.reason) };
  }
  return { answer: distill(reply), final: true };
}

// Что сверять у записи: живые работы того же вида и имени и то, что стоит в игре. Сборка — снимок, поэтому картинку живой работы берёт
// лишь та, чьё содержимое совпало с записью (`work-cover-keys.js`); имени мало.
const planFor = (entry, answer) => {
  if (answer === undefined) return null;
  return buildCoverPlan(entry, { shape: answer?.shape ?? null, installedState: installedEditorState(entry.slotId) });
};

const BuildWorkCover = (props) => {
  const { entry } = props;
  const { code, name, slotId } = entry;
  const { workKind, section } = entry;
  const index = props.index === undefined ? 0 : props.index;

  // undefined — ответа ещё не было; null — чтение окончательно не удалось
  const seedAnswer = () => ledger.peek(code);
  const [answer, setAnswer] = useState(seedAnswer);

  useEffect(() => {
    const watch = { live: true };
    ledger.fetch(code, consult).then((found) => {
      if (watch.live) setAnswer(found);
    });
    return () => {
      watch.live = false;
    };
  }, [code]);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- план зависит от полей записи, а не от её объекта
  const plan = useMemo(() => planFor(entry, answer), [answer, code, name, slotId, workKind]);

  // Сверять нечего — ключей нет сразу, без мигания; есть что сверять — пустое место, пока сверка не кончилась.
  const [checked, setChecked] = useState({ plan: null, keys: NO_KEYS });
  useEffect(() => {
    if (!plan?.pending) return undefined;
    const watch = { live: true };
    matchBuildCoverKeys(plan).then((keys) => {
      if (watch.live) setChecked({ plan, keys });
    });
    return () => {
      watch.live = false;
    };
  }, [plan]);

  let liveKeys;
  if (plan !== null) liveKeys = plan.pending ? (checked.plan === plan ? checked.keys : undefined) : NO_KEYS;
  // Свой снимок сборки — первым: он лежит с создания и от правок в мастерской не меняется.
  const coverKeys = useMemo(() => (liveKeys === undefined ? undefined : [buildWorkCoverKey(code), ...liveKeys]), [code, liveKeys]);

  const work = useMemo(() => {
    if (answer === undefined || coverKeys === undefined) return null;
    const key = `build:${code.length}:${name}`;
    return { key, workKind, slotId, section, state: answer?.state ?? null, coverKeys };
  }, [answer, code, name, workKind, slotId, section, coverKeys]);

  if (work === null) return <span aria-hidden="true" className="workshop-cover" />;
  return <WorkCover work={work} index={index} />;
};

export default BuildWorkCover;
