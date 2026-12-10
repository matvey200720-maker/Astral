/*
 * Урезанная сборка игры: в архиве игры нет целой папки, поверх которой Astral собирает своё.
 *
 * Журнал тестера 27.11.2026 (1.0.11): `update.rpf` 255 МБ вместо родного — чужая сборка выбросила из него
 * `x64/patch/data/cdimages/scaleform_minimap.rpf` (мини-карта) и `x64/audio` (звуки игры). Помощник и движок отвечают на
 * чтение такой записи «RPF directory not found: <папка>». Это не сбой Astral, а файлы игры: проверка фильма мини-карты при
 * каждом запуске и студия звука на каждое действие писали `[error]` со стеком, а окно показывало сырое английское.
 *
 * Здесь — одно правило для таких чтений: отказ словами с кодом `ASTRAL_GAME_TRIMMED` (журнал приложения — предупреждение без
 * стека, одинаковые подряд сливаются: `app-log.js`) и меткой `archive=… part=…` в тексте. Код через IPC окну не доходит, а
 * метка доходит: окно говорит своё на языке человека (`installFailure.js`, семейство «game-trimmed»). Ответ помощника на
 * такое чтение — ответ, а не срыв (`native-engine.js: isExpectedEngineAnswer`).
 */

export const GAME_TRIMMED_CODE = "ASTRAL_GAME_TRIMMED";

const DIRECTORY_NOT_FOUND = /RPF directory not found:\s*([^\s;,]+)/i;
const TRAILING_PUNCTUATION = /[.,;:)'"»]+$/;

/** Папка, которой нет в архиве, — из ответа помощника или движка; не тот ответ — `null`. */
export function trimmedGamePart(error) {
  const found = DIRECTORY_NOT_FOUND.exec(String(error?.message ?? error ?? ""));
  const part = found ? found[1].replace(TRAILING_PUNCTUATION, "") : "";
  return part || null;
}

export const isGameTrimmed = (error) => error?.code === GAME_TRIMMED_CODE;

/**
 * Отказ «в архиве игры нет папки»: `archive` — имя файла архива игры (`update.rpf`), `part` — папка, которой нет. `lead` —
 * чем начать текст (что не вышло), `cause` — исходная ошибка помощника.
 */
export function trimmedGameRefusal({
  archive = "update.rpf",
  part,
  lead = "",
  cause = null,
}) {
  const name = String(archive || "update.rpf")
    .split(/[\\/]/)
    .pop();
  const sentence = `В ${name} вашей игры нет папки ${part}: файлы игры заменены урезанной сборкой.`;
  const error = new Error(
    `${lead ? `${lead} ` : ""}${sentence} ${GAME_TRIMMED_CODE} archive=${name} part=${part}`,
  );
  return Object.assign(error, {
    code: GAME_TRIMMED_CODE,
    archive: name,
    part,
    ...(cause ? { cause } : {}),
  });
}

/** Ошибка чтения архива игры — отказом урезанной сборки, если это она; иначе та же ошибка. */
export function asTrimmedGame(
  error,
  { archive = "update.rpf", lead = "" } = {},
) {
  if (isGameTrimmed(error)) return error;
  const part = trimmedGamePart(error);
  return part
    ? trimmedGameRefusal({ archive, part, lead, cause: error })
    : error;
}
