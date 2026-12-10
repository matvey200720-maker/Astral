import fs from "node:fs/promises";
import path from "node:path";

/*
 * Файлы настроек игры, к которым Windows не пускает, — «Только чтение» и
 * «Контролируемый доступ к папкам» (журнал игрока 09.12.2026, Astral 1.0.29:
 * пятнадцать «Применить» подряд, и все — `EPERM`).
 *
 * Игроки ставят `settings.xml` «Только чтение» нарочно: иначе игра при выходе
 * сбрасывает графику. Для Astral это значило две ловушки.
 *
 * 1. `fs.writeFile` в такой файл даёт `EPERM`. Теперь атрибут снимается на
 *    время записи и возвращается как был: намерение человека — файл остаётся
 *    «Только чтение», — сохраняется, а графика ложится.
 * 2. `fs.copyFile` (в Windows это `CopyFileW`) переносит атрибут на копию.
 *    Первая копия-страховка (`settings.last.xml`) выходила «Только чтение»,
 *    и каждая следующая копия поверх неё падала `EPERM` ещё до записи:
 *    человек застревал навсегда. Копии-страховки больше не наследуют атрибут,
 *    а уже застрявшая копия расчищается сама при следующей записи.
 *
 * Если и после этого Windows отказывает (файл защищён Защитником, у Astral
 * нет права), ошибка — не сырой `EPERM`, а отказ с именем файла и тем, что
 * сделать (`SettingsFileAccessError`). Текст русский: окно переводит его
 * шаблоном словаря (`ui-text/zone-settings-readonly-0912.js`).
 */

export const SETTINGS_ACCESS_CODE = "ASTRAL_SETTINGS_ACCESS_DENIED";

const DENIED = new Set(["EPERM", "EACCES", "EROFS"]);
const OWNER_WRITE = 0o200;

/** Отказ ОС в доступе к файлу (не «нет файла» и не «занят»). */
export const isAccessDenied = (error) => DENIED.has(error?.code);

/** Куда писать одну строку журнала о том, что сделал модуль; главный процесс задаёт при регистрации каналов. */
let journal = null;
export function configureSettingsFileLog(write) {
  journal = typeof write === "function" ? write : null;
}
function note(message) {
  try {
    journal?.(message);
  } catch {
    /* Журнал не должен ронять запись настроек. */
  }
}

/** Имя для сообщения человеку: «GTAV Enhanced\settings.xml» — папка и файл, без пути с его именем. */
export function settingsFileLabel(file) {
  return `${path.basename(path.dirname(String(file || "")))}\\${path.basename(String(file || ""))}`;
}

const FIX =
  "Снимите «Только чтение» в свойствах файла или разрешите Astral в «Защита от программ-шантажистов → Контролируемый доступ к папкам», затем повторите.";

/** Текст отказа записи в файл настроек: ключ словаря окна — этот же шаблон со вставкой `{0}`. */
export const writeDeniedMessage = (label) =>
  `Не удалось записать «${label}»: Windows не даёт менять файл. ${FIX}`;

/** Текст отказа записи копии-страховки: ключ словаря окна — этот же шаблон со вставкой `{0}`. */
export const backupDeniedMessage = (label) =>
  `Не удалось сохранить копию «${label}»: Windows не даёт записать файл. ${FIX}`;

/**
 * Windows отказала даже после снятия «Только чтение». Имя ошибки кончается на
 * `Error`: слой моста окна срезает такую приставку у текста (`preload.cjs`).
 */
export class SettingsFileAccessError extends Error {
  constructor(file, action, cause) {
    const label = settingsFileLabel(file);
    super(
      action === "backup"
        ? backupDeniedMessage(label)
        : writeDeniedMessage(label),
    );
    this.name = "SettingsFileAccessError";
    this.code = SETTINGS_ACCESS_CODE;
    this.file = file;
    this.label = label;
    this.action = action;
    this.cause = cause;
  }
}

/** Режим файла, если он «Только чтение», иначе `null` (и если файла нет). */
async function readOnlyMode(file) {
  try {
    const { mode } = await fs.stat(file);
    return (mode & OWNER_WRITE) === 0 ? mode : null;
  } catch {
    return null;
  }
}

/** Снять «Только чтение»; вернуть прежний режим, чтобы вернуть его потом, или `null`, если снимать нечего. */
async function lift(file) {
  const mode = await readOnlyMode(file);
  if (mode === null) return null;
  await fs.chmod(file, mode | OWNER_WRITE);
  return mode;
}

async function putBack(file, mode) {
  if (mode === null) return true;
  try {
    await fs.chmod(file, mode);
    return true;
  } catch {
    return false;
  }
}

const deny = (file, action) => (error) => {
  throw isAccessDenied(error)
    ? new SettingsFileAccessError(file, action, error)
    : error;
};

/**
 * Записать файл настроек. «Только чтение» на время записи снимается и
 * возвращается; в журнал — одна строка о том, что так сделано.
 */
export async function writeSettingsFile(file, data, options) {
  const mode = await lift(file).catch(deny(file, "write"));
  try {
    await fs.writeFile(file, data, options);
  } catch (error) {
    await putBack(file, mode);
    return deny(file, "write")(error);
  }
  if (mode === null) return;
  const back = await putBack(file, mode);
  note(
    back
      ? `«${settingsFileLabel(file)}» стоит «Только чтение»: Astral снял атрибут, записал настройки и вернул его.`
      : `«${settingsFileLabel(file)}» стоял «Только чтение»: Astral записал настройки, но вернуть атрибут не смог.`,
  );
}

/**
 * Положить `temp` на место `file` переименованием: недописанный файл игра
 * прочла бы как сброс. «Только чтение» с прежнего файла снимается (иначе
 * `rename` падает `EPERM`) и ложится на новый.
 */
export async function replaceSettingsFile(temp, file) {
  let mode = null;
  try {
    mode = await lift(file);
    await fs.rename(temp, file);
  } catch (error) {
    await putBack(file, mode);
    await fs.rm(temp, { force: true }).catch(() => {});
    return deny(file, "write")(error);
  }
  if (mode === null) return;
  const back = await putBack(file, mode);
  note(
    back
      ? `«${settingsFileLabel(file)}» стоит «Только чтение»: Astral заменил файл и вернул атрибут.`
      : `«${settingsFileLabel(file)}» стоял «Только чтение»: Astral заменил файл, но вернуть атрибут не смог.`,
  );
}

/**
 * Копия-страховка рядом с файлом настроек. Не наследует «Только чтение»
 * исходника, а застрявшую «Только чтение» копию поверх себя расчищает.
 */
export async function copyBackup(source, backup) {
  let stuck = null;
  try {
    stuck = await lift(backup);
    await fs.copyFile(source, backup);
    await lift(backup);
  } catch (error) {
    return deny(backup, "backup")(error);
  }
  if (stuck !== null)
    note(
      `Копия «${settingsFileLabel(backup)}» застряла «Только чтение»: Astral сняла атрибут и записала копию заново.`,
    );
}

/**
 * Копия поверх файла настроек (откат из страховки): «Только чтение» у файла
 * снимается на время копии и возвращается, а у страховки его нет.
 */
export async function copyOverSettings(source, file) {
  let mode = null;
  try {
    mode = await lift(file);
    await fs.copyFile(source, file);
    await lift(file);
  } catch (error) {
    await putBack(file, mode);
    return deny(file, "write")(error);
  }
  if (mode === null) return;
  const back = await putBack(file, mode);
  note(
    back
      ? `«${settingsFileLabel(file)}» стоит «Только чтение»: Astral вернул настройки из копии и вернул атрибут.`
      : `«${settingsFileLabel(file)}» стоял «Только чтение»: Astral вернул настройки из копии, но вернуть атрибут не смог.`,
  );
}

/** Режим «Только чтение» живого файла перед его заменой — чтобы вернуть на новый (`settings-package.js`). */
export const readOnlyModeOf = readOnlyMode;
export const restoreReadOnlyMode = putBack;
