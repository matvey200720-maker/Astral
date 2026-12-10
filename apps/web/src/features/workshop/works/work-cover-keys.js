import { workSignature } from "../install-queue/signature.js";
import { listWorkshopWorks } from "./workshop-works.js";
import { slotCoverKey } from "./work-covers.js";

/*
 * Где лежит снимок работы — один ответ на библиотеку, «Мои работы» и сборки (31.10.2026, владелец: одна работа в библиотеке и в сборке выглядела
 * по-разному). Раньше у каждого был свой ключ: библиотека спрашивала `project:<id>` и «Мои работы», а сборка — свой `work:project:<id>:<плитка>` и
 * `build:<длина кода>:<имя>`, под которыми снимков не лежит никогда, поэтому в сборке всегда стоял запасной вид.
 *
 * Порядок: проект студии → сохранённая работа → снимок поставленного без сохранения (`slot:<плитка>`, его пишет «Применить»).
 *
 * Сборка — снимок (04.12.2026, владелец: «сборка меняется сама»): её карточка берёт сначала свой снимок (`buildWorkCoverKey`, он ложится при
 * создании сборки), потом снимок живой работы, только если та же по содержимому, а не по имени, — см. `buildEntryCoverKeys`. Библиотека и «Мои
 * работы» спрашивают у живой работы то, что в ней лежит сейчас.
 */

/* Ключи, под которыми снимки лежат на самом деле (`work-covers.js`). */
const SAVED_KEY = /^(work|project):[^:]+$/;

/** Ключ обложки работы, что стоит в слоте: проект студии — по id, работа редактора — по «Моим работам». */
export function installedCoverKey(slotId, projectId = "") {
  if (projectId) return `project:${projectId}`;
  return listWorkshopWorks().find((item) => item.installed && item.slotId === slotId)?.key || "";
}

/**
 * Ключи снимка работы по порядку: первый найденный и есть её картинка.
 * `work` — `{ coverKey?, key?, slotId, projectId?, installed? }`; `installed` — работа стоит в игре (библиотека, «стоит в игре» у сборки).
 */
export function workCoverKeys(work) {
  if (!work) return [];
  const keys = [
    work.coverKey,
    work.projectId ? `project:${work.projectId}` : "",
    SAVED_KEY.test(String(work.key || "")) ? work.key : "",
  ];
  /* У проекта снимок свой, он уже назван. */
  if (work.installed && work.slotId && !work.projectId) keys.push(installedCoverKey(work.slotId), slotCoverKey(work.slotId));
  return [...new Set(keys.filter(Boolean))];
}

/**
 * Что проверить у записи сборки: живые работы того же вида и имени и снимок, что стоит на месте работы в игре. `shape` — содержимое записи
 * (`templateShape` шаблона её кода); без него проверять нечего. `pending: false` — кандидатов нет, ключей не будет, и ждать нечего.
 */
export function buildCoverPlan(entry, { shape = null, installedState = null } = {}) {
  const none = { entry, shape, saved: [], installedState: null, pending: false };
  if (!entry || typeof shape !== "string") return none;
  const saved = listWorkshopWorks().filter((item) => item.workKind === entry.workKind && item.name === entry.name);
  const standing = typeof installedState === "string" && installedState ? installedState : null;
  return { ...none, saved, installedState: standing, pending: saved.length > 0 || standing !== null };
}

/* Строка правки живой работы совпала с записью — содержимое то же; иначе — сверка по тому, что выйдет из кода. */
async function sameContent(shape, state, shapeOf) {
  if (state === shape) return true;
  return (await shapeOf()) === shape;
}

/**
 * Ключи снимка работы из кода сборки, по порядку: сохранённая работа того же вида и имени и, если в игре стоит она же, снимок поставленного
 * (`slot:<плитка>`). Работа годится, только когда её содержимое то же, что в записи: сборка — снимок, и новая работа с тем же именем
 * (другие эффекты, другой прицел) её картинкой не становится. Совпадения нет — ключей нет, и у работы запасной вид: её рисует запись.
 */
export async function matchBuildCoverKeys(plan) {
  if (!plan?.pending) return [];
  const { entry, shape, saved, installedState } = plan;
  try {
    /* Сверка тянет за собой упаковку работ в код: библиотека, что берёт ключи отсюда, этого не грузит. */
    const { shapeOfInstalled, shapeOfSavedWork } = await import("./build-work-match.js");
    const verdicts = await Promise.all([
      ...saved.map((item) => sameContent(shape, item.state, () => shapeOfSavedWork(item))),
      installedState === null
        ? false
        : sameContent(shape, installedState, () => shapeOfInstalled(entry.workKind, entry.name, installedState)),
    ]);
    const keys = saved.filter((item, at) => verdicts[at]).map((item) => item.key);
    if (verdicts[saved.length]) keys.push(slotCoverKey(entry.slotId));
    return [...new Set(keys.filter(Boolean))];
  } catch {
    return [];
  }
}

/**
 * Ключ снимка, который сборка держит у себя (`features/builds/build-own-covers.js`): по коду записи, а код и есть содержимое работы.
 * Правят или удаляют работу в мастерской — снимок сборки остаётся, и карточка выглядит так же, как в миг создания.
 */
export const buildWorkCoverKey = (code) => `build-work:${workSignature(String(code ?? ""))}`;

/** Те же ключи одним вызовом: план и сверка. */
export const buildEntryCoverKeys = (entry, options) => matchBuildCoverKeys(buildCoverPlan(entry, options));
