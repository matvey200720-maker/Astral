import { writeWindowLog } from "../../app-errors/report.js";

/*
 * Журнал обложек (12.12.2026, «не прогружаются фотки превью»): по журналу приложения должно быть видно, какая обложка, на каком шаге и
 * почему сорвалась. `<img>` причину не говорит, поэтому после сбоя окно спрашивает тот же адрес у своей службы: статус ответа, код
 * ошибки чтения (`EBUSY`, `EPERM` — антивирус или диск) или «файл пришёл, картинка не разобралась». Одна строка на вид, шаг и причину
 * за запуск окна; запросов причины — не больше `ASK_LIMIT`. Подключается по `import()`, только при сбое.
 */

const noted = new Set();
const NOTED_LIMIT = 60;
const ASK_LIMIT = 12;
const ASK_WAIT_MS = 4000;
const reasons = new Map();

async function askService(src) {
  try {
    const answer = await fetch(src, {
      cache: "no-store",
      signal: AbortSignal.timeout(ASK_WAIT_MS),
    });
    if (!answer.ok) {
      let code = "";
      try {
        code = String((await answer.json())?.code || "").slice(0, 40);
      } catch {
        code = "";
      }
      return `ответ службы ${answer.status}${code ? ` (${code})` : ""}`;
    }
    const size = (await answer.arrayBuffer()).byteLength;
    return `файл пришёл (${size} Б), картинка не разобралась`;
  } catch (error) {
    return `служба не ответила (${String(error?.name || "ошибка").slice(0, 40)})`;
  }
}

function reasonOf(src) {
  if (!src) return "без адреса";
  if (src.startsWith("data:") || src.startsWith("blob:"))
    return "картинка из памяти окна не разобралась";
  if (!src.startsWith("/")) return "адрес не у своей службы";
  if (!reasons.has(src)) {
    if (reasons.size >= ASK_LIMIT)
      return "причину не спрашивали: сбоев слишком много";
    reasons.set(src, askService(src));
  }
  return reasons.get(src);
}

const shortAddress = (src) =>
  String(src || "").startsWith("data:")
    ? `data:… ${src.length} знаков`
    : String(src || "").slice(0, 200);

/** `kind` — вид обложки или место; `stage` — что случилось; `src` — адрес картинки; `why` — причина, если её знает место сбоя. */
export async function noteCoverFailure({
  kind = "",
  stage = "",
  src = "",
  why = "",
} = {}) {
  try {
    const reason = why || (await reasonOf(String(src || "")));
    const key = `${kind}|${stage}|${reason}`;
    if (noted.has(key)) return;
    if (noted.size >= NOTED_LIMIT) noted.clear();
    noted.add(key);
    writeWindowLog({
      level: "warn",
      source: "covers",
      message: `Обложка «${kind || "?"}»: ${stage}; ${reason}`.slice(0, 500),
      detail: shortAddress(src),
    });
  } catch {
    /* Журнал окна не роняет. */
  }
}

/** Забыть записанное (тесты). */
export const forgetCoverNotes = () => {
  noted.clear();
  reasons.clear();
};
