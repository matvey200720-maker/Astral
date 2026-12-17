import { WORKSHOP_DRAFT_KEY, WORKSHOP_DRAFTS_KEY, WORKSHOP_STORAGE_KEY } from "./constants.js";
import { migrateWorkshopProject } from "./project.js";
import { compactProjectInstallations } from "./installation-record.js";
import { packProjectModules, unpackProjectModules } from "./pack-draft.js";

// Проекты мастерской и черновики восстановления в localStorage.
// Записи, которые не удалось привести к проекту, не теряются: они уходят в карантин
// и при каждой записи возвращаются в хвост списка.

const DRAFT_LIMIT = 4;

const here = () => globalThis.localStorage;
const stampNow = () => new Date().toISOString();

// Выполнить и вернуть результат; любое исключение заменяется запасным значением.
const attempt = (job, otherwise) => {
  try {
    return job();
  } catch {
    return otherwise;
  }
};

// Черновик мог лечь сжатым (`pack-draft.js`): разворачиваем до миграции; битый сжатый — как нечитаемый.
const migrated = (value) =>
  attempt(() => migrateWorkshopProject(unpackProjectModules(value)), null);

// ---------- проекты ----------

const storedList = (storage) => {
  const list = attempt(() => JSON.parse(storage.getItem(WORKSHOP_STORAGE_KEY) || "[]"), []);
  return Array.isArray(list) ? list : [];
};

// Исход одной записи: мигрированный проект или запись для карантина.
// Миграция ставит «сейчас»; настоящее время сохранения берём из самой записи.
function revive(raw) {
  try {
    const project = migrateWorkshopProject(raw);
    const savedAt = raw.updatedAt;
    if (typeof savedAt === "string" && savedAt) project.updatedAt = savedAt;
    return { project };
  } catch (error) {
    return { rejected: { raw, reason: error?.message || "invalid" } };
  }
}

export function readWorkshopProjectRecords(storage = here()) {
  const revived = storedList(storage).map(revive);
  const newerFirst = (a, b) => b.updatedAt.localeCompare(a.updatedAt);
  return {
    projects: revived.flatMap(({ project = [] }) => project).sort(newerFirst),
    quarantined: revived.flatMap(({ rejected = [] }) => rejected),
  };
}

export const readWorkshopProjects = (storage) => readWorkshopProjectRecords(storage).projects;

// Квота хранилища окна: имя в Chromium и Firefox, код у старых движков.
const isQuotaError = (error) =>
  error?.name === "QuotaExceededError" ||
  error?.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
  error?.code === 22 ||
  error?.code === 1014;

// Сначала уходит то, что восстановлению не нужно: прежний общий черновик и «чистые» (без несохранённых правок).
function releaseSpareDrafts(storage) {
  attempt(() => storage.removeItem(WORKSHOP_DRAFT_KEY));
  const drafts = loadDrafts(storage);
  const open = Object.entries(drafts).filter(([, record]) =>
    isOpenDraft(record),
  );
  if (open.length !== Object.keys(drafts).length)
    commitDrafts(freshestEntries(open), storage);
}

// Потом оставшиеся черновики ложатся сжатыми; несохранённые правки не теряются.
function packStoredDrafts(storage) {
  const entries = freshestEntries(Object.entries(loadDrafts(storage))).map(
    ([id, record]) => [
      id,
      {
        ...record,
        project: packProjectModules(record.project),
        ...(record.origin && { origin: packProjectModules(record.origin) }),
      },
    ],
  );
  if (entries.length === 0) return;
  attempt(() =>
    storage.setItem(
      WORKSHOP_DRAFTS_KEY,
      JSON.stringify(Object.fromEntries(entries)),
    ),
  );
}

// Квота общая на всё окно: проекты делят её с черновиками, обложками и «Моими работами». Записи установок идут
// без состояния движка (`installation-record.js`); не влезло — сначала освобождаем черновики, потом сжимаем
// их, и только если и тогда не влезло, отказ уходит наверх прежним исключением.
/* Чем кончилась последняя запись проектов — исключением или `null`. Студия при отказе сохранения тост уже показала и отдаёт
   `null`; установке же нужна причина: «Не удалось сохранить работу» без слов про память окна — тот же тупик, что у залазов. */
let lastWriteFailure = null;
export const workshopWriteFailure = () => lastWriteFailure;

export function writeWorkshopProjects(projects, storage = here()) {
  try {
    storeWorkshopProjects(projects, storage);
    lastWriteFailure = null;
  } catch (error) {
    lastWriteFailure = error;
    throw error;
  }
}

function storeWorkshopProjects(projects, storage) {
  if (!storage) return;
  const { quarantined } = readWorkshopProjectRecords(storage);
  const combined = [
    ...projects.map(compactProjectInstallations),
    ...quarantined.map((entry) => entry.raw),
  ];
  const text = JSON.stringify(combined);
  try {
    storage.setItem(WORKSHOP_STORAGE_KEY, text);
    return;
  } catch (first) {
    if (!isQuotaError(first)) throw first;
    for (const makeRoom of [releaseSpareDrafts, packStoredDrafts]) {
      makeRoom(storage);
      try {
        storage.setItem(WORKSHOP_STORAGE_KEY, text);
        return;
      } catch (error) {
        if (!isQuotaError(error)) throw error;
      }
    }
    throw first;
  }
}

export function upsertWorkshopProject(project, storage = here()) {
  const saved = migrateWorkshopProject({ ...project, updatedAt: stampNow() });
  const existing = readWorkshopProjects(storage);
  writeWorkshopProjects([saved, ...existing.filter((other) => other.id !== saved.id)], storage);
  clearProjectDraft(saved.id, storage);
  return saved;
}

// ---------- черновики по проектам ----------

const PLAIN_OBJECT = "[object Object]";

// «id проекта → запись»; всё, что не обычный объект, читается как пустое.
function loadDrafts(storage) {
  const found = attempt(() => JSON.parse(storage.getItem(WORKSHOP_DRAFTS_KEY) || "{}"), null);
  return Object.prototype.toString.call(found) === PLAIN_OBJECT ? found : {};
}

// Штамп всегда больше любого из уже записанных: два сохранения в одну миллисекунду различимы.
function nextStamp(drafts) {
  let stamp = Date.now();
  for (const record of Object.values(drafts)) {
    stamp = Math.max(stamp, (Number(record?.stamp) || 0) + 1);
  }
  return stamp;
}

const newerStampFirst = (a, b) => (b.stamp || 0) - (a.stamp || 0);

// Записи без проекта отпадают, свежие вперёд, остаются четыре.
function freshestEntries(entries) {
  const withProject = entries.filter((pair) => pair[1]?.project);
  withProject.sort((a, b) => newerStampFirst(a[1], b[1]));
  return withProject.slice(0, DRAFT_LIMIT);
}

// Не влезло — ещё раз только с самым свежим; и это не влезло — молча ничего.
function commitDrafts(entries, storage) {
  if (entries.length === 0) {
    storage.removeItem(WORKSHOP_DRAFTS_KEY);
    return;
  }
  const packed = (chosen) =>
    chosen.map(([id, record]) => [
      id,
      {
        ...record,
        project: packProjectModules(record.project),
        ...(record.origin && { origin: packProjectModules(record.origin) }),
      },
    ]);
  // Все как есть; не влезло — сжатыми (правки не теряются); и это не влезло — только самый свежий, тоже сначала как есть.
  const tries = [
    entries,
    packed(entries),
    entries.slice(0, 1),
    packed(entries.slice(0, 1)),
  ];
  tries.some((chosen) =>
    attempt(() => {
      const text = JSON.stringify(Object.fromEntries(chosen));
      storage.setItem(WORKSHOP_DRAFTS_KEY, text);
      return true;
    }, false),
  );
}

function putProjectDraft(storage, project, { base, origin, clean }) {
  const drafts = loadDrafts(storage);
  const record = Object.assign(
    { at: stampNow(), stamp: nextStamp(drafts), base, project },
    origin && { origin },
    clean && { clean },
  );
  commitDrafts(freshestEntries(Object.entries({ ...drafts, [project.id]: record })), storage);
  storage.removeItem(WORKSHOP_DRAFT_KEY);
}

export function saveRecoveryDraft(project, storage = here(), options = {}) {
  const { base = "", origin = null, clean = false } = options;
  if (!storage) return;
  if (project?.id) putProjectDraft(storage, project, { base, origin, clean });
  else storage.setItem(WORKSHOP_DRAFT_KEY, JSON.stringify(project));
}

// Отпечаток проекта считается при открытии редактора и на каждый черновик: по индексам, без `split("")` — тот строил массив из
// строки на каждый знак (проект в 200 КБ — 2,5 мс против 0,2; в 1,2 МБ — 12–19 против 1–3). Результат тот же: единицы — коды UTF-16.
export function draftBase(savedFingerprint) {
  const text = String(savedFingerprint || "");
  let hash = 2166136261;
  for (let at = 0; at < text.length; at += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(at), 16777619);
  }
  return `${text.length.toString(36)}:${(hash >>> 0).toString(36)}`;
}

const draftOf = (storage, id) => loadDrafts(storage)[id] ?? {};

export function readProjectDraft(id, base, storage = here()) {
  const draft = draftOf(storage, id);
  return draft.project && draft.base === base ? migrated(draft.project) : null;
}

export function readProjectDraftOrigin(id, storage = here()) {
  const origin = id ? draftOf(storage, id).origin : null;
  return origin ? migrated(origin) : null;
}

// Общий (прежний) черновик уходит, если он нечитаем, пуст или это тот же проект.
// Сбой снятия в первой попытке ловит тот же обработчик: снимаем ещё раз, и уже без защиты.
function dropLegacyDraft(id, storage) {
  const remove = () => storage.removeItem(WORKSHOP_DRAFT_KEY);
  try {
    const legacy = JSON.parse(storage.getItem(WORKSHOP_DRAFT_KEY));
    if (!legacy || legacy.id === id) remove();
  } catch {
    remove();
  }
}

export function clearProjectDraft(id, storage = here()) {
  if (!storage) return;
  dropLegacyDraft(id, storage);
  const drafts = loadDrafts(storage);
  if (!(id in drafts)) return;
  const others = Object.entries(drafts).filter(([key]) => key !== String(id));
  commitDrafts(freshestEntries(others), storage);
}

const isOpenDraft = (record) => Boolean(record?.project) && !record.clean;

export function readRecoveryDraft(storage = here()) {
  return attempt(() => {
    const legacy = storage.getItem(WORKSHOP_DRAFT_KEY);
    if (legacy) return migrateWorkshopProject(JSON.parse(legacy));
    const [newest] = Object.values(loadDrafts(storage))
      .filter(isOpenDraft)
      .sort(newerStampFirst);
    return newest
      ? migrateWorkshopProject(unpackProjectModules(newest.project))
      : null;
  }, null);
}
