import { workSignature } from "../install-queue/signature.js";
import { WORK_KINDS } from "./work-kinds.js";
import { readWorkCode, savedWorkCode } from "./work-transfer.js";

/*
 * Та же ли это работа, что лежит в коде сборки (04.12.2026, владелец: «сборка меняется сама»).
 *
 * Сборка — снимок: её карточка показывает то, что было в мастерской в миг создания. Картинка карточки берётся у живой работы
 * (`work-cover-keys.js`), и раньше «та же» значило «того же вида и с тем же именем»: имена у работ стандартные или не меняются при правке,
 * поэтому после установки другого эффекта старая сборка показывала его кадр. Теперь живая работа годится, только когда её содержимое
 * совпало с записью сборки.
 *
 * Содержимое сравнивается не строками правки (у кода своя, переносимая форма: часть набора эффектов, небо с точностью игры, проект
 * студии без картинок), а тем, что получится, если работу сложить в код и открыть: работа и запись проходят один путь
 * `savedWorkCode` → `readWorkCode`, поэтому форма не мешает, а разбор нынешней версии приводит к одному виду и записи, которую сложила
 * прежняя версия.
 */

/**
 * Содержимое шаблона кода, каким его откроет редактор: строка правки или модули проекта студии. `null` — сравнивать нечего.
 * У проекта из кода id каждый раз новый, а макет лазания носит его в `designId`: в сравнение этот шум не идёт.
 */
export function templateShape(template) {
  if (!template) return null;
  if (!template.project)
    return typeof template.state === "string" ? template.state : null;
  const modules = template.project.modules || {};
  const picked = {};
  for (const id of WORK_KINDS[template.kind]?.modules || Object.keys(modules))
    picked[id] = modules[id] ?? null;
  const design = picked.climbs?.design;
  if (design)
    picked.climbs = { ...picked.climbs, design: { ...design, designId: "" } };
  return JSON.stringify(picked);
}

/* Проект студии по id — таким, каким его читает мастерская (с миграцией), как при создании сборки. */
async function studioProject(projectId) {
  const { readWorkshopProjects } =
    await import("../../../components/desktop/workshop/workshop-project.js");
  return (
    (readWorkshopProjects() || []).find(
      (project) => project?.id === projectId,
    ) || null
  );
}

/* Работа → код → шаблон: вид содержимого так, как его увидит тот, кто откроет код. */
async function shapeOfWork(work, project) {
  const packed = await savedWorkCode(work, project);
  const code = typeof packed === "string" ? packed : packed?.code;
  const { templates } = await readWorkCode(code);
  return templateShape(
    templates.find((item) => item.kind === work.workKind) ?? templates[0],
  );
}

/*
 * Ответы помнятся: упаковка и разбор — это сжатие и разбор проекта, а карточек с одной работой в окне много (небо весит больше
 * мегабайта). Помнится обещание, поэтому одновременные карточки не повторяют работу. Сбой — `null`, и он тоже запоминается.
 */
const REMEMBERED = 48;
const shapes = new Map();

function remembered(key, make) {
  const known = shapes.get(key);
  if (known) return known;
  const job = Promise.resolve()
    .then(make)
    .catch(() => null);
  if (shapes.size >= REMEMBERED) shapes.delete(shapes.keys().next().value);
  shapes.set(key, job);
  return job;
}

export const forgetBuildWorkShapes = () => {
  shapes.clear();
};

const signatureOf = (state) =>
  typeof state === "string" ? workSignature(state) : "";

/**
 * Содержимое сохранённой работы из `listWorkshopWorks()` как в коде сборки; `null` — в код не складывается.
 * Работа правится — меняется `updatedAt` (и подпись правки у работ редакторов), и ответ считается заново.
 */
export function shapeOfSavedWork(work) {
  const key = `work|${work.key}|${work.updatedAt}|${work.workKind}|${work.name}|${signatureOf(work.state)}`;
  return remembered(key, async () => {
    if (!WORK_KINDS[work.workKind]?.studio) return shapeOfWork(work, null);
    const project = await studioProject(work.projectId);
    return project ? shapeOfWork(work, project) : null;
  });
}

/** Содержимое снимка, что стоит в игре на месте работы (`installedEditorState`), как в коде сборки под именем `name`. */
export function shapeOfInstalled(workKind, name, state) {
  return remembered(`slot|${workKind}|${name}|${signatureOf(state)}`, () =>
    shapeOfWork({ workKind, name, state }, null),
  );
}
