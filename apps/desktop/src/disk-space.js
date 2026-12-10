import fs from "node:fs/promises";
import path from "node:path";

/*
 * «Мало места на диске» словами, с буквой диска и в гигабайтах (журнал игрока 27.11.2026): место на диске C: кончилось, а
 * человек читал «Недостаточно места на диске.» из .NET (язык Windows), сырое `ENOSPC: no space left on device` через 150 секунд
 * работы и «для удаления нужно 5 ГБ» без слова о том, сколько свободно. Здесь — один отказ с кодом `ASTRAL_INSUFFICIENT_SPACE`
 * для всех мест, где это узнаётся: проверка ДО начала (`ensureRoom`), сбой посередине (`explainDiskFull`) и каталожная
 * установка (`install-safety.js`). Окно разбирает хвост `(ASTRAL_INSUFFICIENT_SPACE drive=C: need=… free=…)` и говорит на своём
 * языке (`utils/installFailure.js`, семейство `no-space`); байты в хвосте — точные, гигабайты в тексте округлены.
 */
export const INSUFFICIENT_SPACE_CODE = "ASTRAL_INSUFFICIENT_SPACE";

const GIB = 1024 ** 3;
/* Гигабайты в словах — десятичные, как в окне (`catalog-utils.js: formatSize`, «Хранилище»): 1 ГБ = 10⁹ байт. */
const GB = 1e9;
/** Гигабайты для слов: нужное округляется вверх (недооценить нехватку хуже, чем переоценить), свободное — вниз; одна цифра после запятой. */
export const gbUp = (bytes) =>
  (Math.ceil((Math.max(0, bytes) / GB) * 10) / 10).toFixed(1).replace(".", ",");
export const gbDown = (bytes) =>
  (Math.floor((Math.max(0, bytes) / GB) * 10) / 10)
    .toFixed(1)
    .replace(".", ",");

/** `C:` для `C:\Users\…`; без буквы (UNC, не Windows) — корень пути. */
export function driveOf(folder) {
  const full = path.resolve(String(folder || "."));
  const letter = /^([A-Za-z]):/.exec(full);
  return letter ? `${letter[1].toUpperCase()}:` : path.parse(full).root || full;
}

/**
 * Отказ «не хватает места». `needBytes` 0 — сколько нужно, не знаем (сбой посередине): в слове только «свободно».
 * Хвост в скобках читает окно; текст до него — по-русски, как у соседних отказов.
 */
export function insufficientSpace({
  root,
  needBytes = 0,
  freeBytes,
  cause = null,
}) {
  const drive = driveOf(root);
  const need = Math.max(0, Math.round(Number(needBytes) || 0));
  const free = Math.max(0, Math.round(Number(freeBytes) || 0));
  const words = need
    ? `Не хватает места на диске ${drive} — нужно ${gbUp(need)} ГБ, свободно ${gbDown(free)} ГБ.`
    : `Не хватает места на диске ${drive} — свободно ${gbDown(free)} ГБ.`;
  const error = new Error(
    `${words} (${INSUFFICIENT_SPACE_CODE} drive=${drive} need=${need} free=${free})`,
  );
  error.name = "InstallBlockedError";
  error.code = INSUFFICIENT_SPACE_CODE;
  error.capacity = { drive, needBytes: need, freeBytes: free };
  if (cause) error.cause = cause;
  return error;
}

/** Свободно на томе, где лежит папка; нет папки — ближайшая существующая выше. `null` — спросить не вышло. */
export async function freeBytesOf(folder, statfs = fs.statfs) {
  let probe = path.resolve(String(folder || "."));
  for (let step = 0; step < 64; step += 1) {
    try {
      const disk = await statfs(probe);
      const free = Number(disk.bavail) * Number(disk.bsize);
      return Number.isFinite(free) ? free : null;
    } catch {
      const parent = path.dirname(probe);
      if (parent === probe) return null;
      probe = parent;
    }
  }
  return null;
}

/**
 * Проверка ДО начала: на томе папки `root` свободно не меньше `needBytes`, иначе отказ с кодом. `needBytes` — нижняя граница
 * (то, без чего работа точно упадёт), а не запас: проверка не вправе отказать в том, что влезло бы. Не смогли спросить — пропускаем.
 */
export async function ensureRoom({ root, needBytes, statfs = fs.statfs }) {
  if (!(needBytes > 0)) return;
  const free = await freeBytesOf(root, statfs);
  if (free !== null && free < needBytes)
    throw insufficientSpace({ root, needBytes, freeBytes: free });
}

/* Те же признаки, что у удаления из библиотеки (`library-removal.js`): коды .NET и Rust, ENOSPC, слова Windows на языках окна. */
const DISK_FULL =
  /\(os error (?:112|39)\)|0x80070070|0x80070027|ENOSPC|no space left|not enough space on the disk|not enough disk space|disk is full|Недостаточно места|Недостатньо місця|Диск заполнен|Диск заповнений|Za mało miejsca|Dysk jest pełny|nicht genügend Speicherplatz|Datenträger ist voll|Espace insuffisant/i;

export function isDiskFull(error) {
  if (!error || error.code === INSUFFICIENT_SPACE_CODE) return false;
  return DISK_FULL.test(`${error.code || ""} ${error.message || ""}`);
}

/*
 * Самая большая одиночная запись Astral — архив игры (`update.rpf`, до ~3,5 ГБ у растительности). Том, на котором после сбоя свободно
 * больше, сбой «диск полон» вызвать не мог: назвать его значило бы написать «не хватает места на диске C: — свободно 40 ГБ».
 */
export const MOST_PLAUSIBLY_FULL_BYTES = 6 * GIB;

/**
 * Сбой «диск полон» посередине работы — тем же отказом со свободным местом на самом тесном из томов `roots` (папка кэша, папка игры).
 * Сколько нужно было, неизвестно. Не смогли спросить ни один том или все просторны — отказ как был (окно скажет общими словами).
 */
export async function explainDiskFull(
  error,
  { roots = [], statfs = fs.statfs } = {},
) {
  if (!isDiskFull(error)) return error;
  let tightest = null;
  for (const root of roots) {
    if (!root) continue;
    const free = await freeBytesOf(root, statfs);
    if (
      free !== null &&
      free < MOST_PLAUSIBLY_FULL_BYTES &&
      (tightest === null || free < tightest.free)
    )
      tightest = { root, free };
  }
  if (!tightest) return error;
  return insufficientSpace({
    root: tightest.root,
    freeBytes: tightest.free,
    cause: error,
  });
}

/**
 * Объяснитель отказа для мастерской (`createWorkshopOperations({ explainFailure })`): диск кончился посередине работы — словами: диск и сколько
 * свободно (журнал игрока 27.11.2026: сырое `ENOSPC` через 150 с). Папка кэша берётся через хранилище окна (`installOptions` создаёт его по
 * требованию, а не только когда менеджер уже поднят) плюс папка игры из запроса: том игры (D:) тоже может быть полным.
 */
export function diskFullExplainer(installOptions, { statfs = fs.statfs } = {}) {
  return async (error, { roots = [] } = {}) => {
    const storage = await Promise.resolve()
      .then(installOptions)
      .catch(() => null);
    return explainDiskFull(error, {
      roots: [storage?.stateDir, ...roots],
      statfs,
    });
  };
}
