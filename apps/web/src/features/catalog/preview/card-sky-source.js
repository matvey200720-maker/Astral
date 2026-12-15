import { readPartFiles } from "../part-workshop.js";
import { skyProjectOf } from "../part-covers/cloud-sky-project.js";
import { partPreviewKey } from "./preview-revision.js";

/*
 * Небо части для кадра карточки — только то, что видно на нём: ясная погода и облака. Настоящая часть таймцикла несёт два десятка файлов по 126 КБ, и разбор всех
 * стоит главному потоку 130–170 мс (замер на части из каталога, 14.12.2026), а `w_clear.xml` с облаками — 10–15 мс, и небо кадра то же. Остальное разбирает
 * «Предпросмотр» по нажатию (`preview-source.js`); файлы читаются один раз на двоих (`readSkyFiles`).
 */

const KEEP = 3;
const reads = new Map();

/** Файлы неба части: карточка и «Предпросмотр» делят одно чтение. Отказ в кэше не живёт, старые части вытесняются. */
export function readSkyFiles(part, read = readPartFiles) {
  const key = partPreviewKey(part, "timecycle");
  if (!reads.has(key)) {
    const job = Promise.resolve(read(part, "timecycle"));
    job.catch(() => reads.delete(key));
    reads.set(key, job);
    while (reads.size > KEEP) reads.delete(reads.keys().next().value);
  }
  return reads.get(key);
}

/** Только для тестов. */
export const forgetSkyFiles = () => reads.clear();

const nameOf = (file) => String(file?.name ?? "").toLowerCase();

/** Что разбирает кадр карточки: ясная погода (нет её — первый файл погоды: небо остаётся игровым, как в «Предпросмотре») и файлы облаков; без файлов погоды — ничего. */
export function cardSkyFiles(files) {
  const sky = (files || []).filter((file) => /^w_[a-z0-9_]+\.xml$/.test(nameOf(file)));
  const weather = sky.find((file) => nameOf(file) === "w_clear.xml") || sky[0];
  return weather ? [weather, ...files.filter((file) => /^(clouds|cloudkeyframes)\.xml$/.test(nameOf(file)))] : [];
}

/** `{ project }` неба для кадра; части без файлов погоды — отказ `PREVIEW_EMPTY`, как у «Предпросмотра». */
export async function loadCardSky(part, deps = {}) {
  const files = cardSkyFiles(await readSkyFiles(part, deps.readPartFiles));
  const own = files.length ? skyProjectOf(files, part?.name || "") : null;
  if (!own?.sky) throw new Error("PREVIEW_EMPTY");
  return { project: own.project };
}
