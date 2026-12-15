import { formatSize } from "../../../../catalog-utils.js";
import { currentUiLanguage, tr } from "../../../../locales/ui.js";
import { trFill } from "../../../../locales/tr-fill.js";
import { LOOP_PREVIEW_MODES } from "../../../live-loop/loop-availability.js";

/*
 * Что говорит загрузка предпросмотра (14.12.2026), одинаково для всех вкладок каталога (вид — `PreviewLoad.jsx`). Ход разбит на шаги, которые
 * человек понимает: «Файлы» (качаем файлы части), «Сцена» (собираем зал, место или кадр), «Текстуры» (накладываем листы автора, только у 3D-сцен). Доля — только
 * настоящая: байты файлов части (петли эффектов, места), листы сцены (`ModelStage`); где её нет (сборка зала арены — минуты), доли нет, и вид показывает, сколько
 * уже идёт. Подписи берутся при показе: язык окна уже известен.
 *
 * Ответ: `{ title, hint, amount, fraction, step, steps }` — `fraction` 0…1 или `null`, `step` — номер идущего шага с нуля, `steps` — подписи шагов.
 */

const SCENE_KINDS = Object.freeze(["arenas", "places"]);

/** Подписи шагов вида: у 3D-сцен три шага, у остальных — два (файлы и кадр). */
export function stepsOf(kind) {
  return SCENE_KINDS.includes(kind) ? [tr("Файлы"), tr("Сцена"), tr("Текстуры")] : [tr("Файлы"), tr("Кадр")];
}

const bytesText = (done, total) => trFill("{0} из {1}", formatSize(done, currentUiLanguage()), formatSize(total, currentUiLanguage()));

const share = (done, total) => (total > 0 ? Math.min(1, Math.max(0, done / total)) : null);

const loopTitle = () => tr("Загружаем живой кадр игры…");

/**
 * Слова окна, пока вид ещё не нарисовал первый кадр.
 * @param {{ kind: string, status: string, progress?: { done: number, total: number } | null, place?: { phase?: string, doneBytes?: number, totalBytes?: number } | null }} input
 */
export function windowWords({ kind, status, progress = null, place = null }) {
  const steps = stepsOf(kind);
  const loop = LOOP_PREVIEW_MODES.includes(kind);
  const base = { hint: "", amount: "", fraction: null, steps };
  if (status === "loading") {
    const fraction = progress ? share(progress.done, progress.total) : null;
    return {
      ...base,
      title: loop ? loopTitle() : tr("Загружаем файлы части"),
      amount: fraction === null ? "" : bytesText(progress.done, progress.total),
      fraction,
      step: 0,
    };
  }
  if (kind === "places" && place?.phase === "download" && Number(place.totalBytes) > 0) {
    const total = Number(place.totalBytes);
    const done = Math.min(total, Math.max(0, Number(place.doneBytes) || 0));
    return { ...base, title: tr("Загружаем файлы части"), amount: bytesText(done, total), fraction: share(done, total), step: 0 };
  }
  if (kind === "places" && place?.phase === "read") return { ...base, title: tr("Разбираем файлы части"), step: 1 };
  if (kind === "arenas") return { ...base, title: tr("Собираем зал арены"), hint: tr("В первый раз это занимает несколько минут"), step: 1 };
  if (kind === "places") return { ...base, title: tr("Собираем сцену"), step: 1 };
  return { ...base, title: loop ? loopTitle() : tr("Загружаем живой предпросмотр"), step: steps.length - 1 };
}

/**
 * Слова сцены, когда вид уже проявился, а кадр догружает своё (`StageLoader` под шкуркой предпросмотра): этап «собираю» или счёт листов.
 * @param {{ kind: string, progress?: { done: number, total: number } | null, stage?: string }} input
 */
export function stageWords({ kind, progress = null, stage = "" }) {
  /* Петля эффекта качает свой ролик под той же карточкой: её слова — про живой кадр игры. */
  if (LOOP_PREVIEW_MODES.includes(kind)) return loopWords({ kind, done: progress?.done || 0, total: progress?.total || 0 });
  const steps = stepsOf(kind);
  const counted = progress && progress.total > 0 && !stage;
  if (!counted) return { title: tr("Собираем сцену"), hint: "", amount: "", fraction: null, steps, step: Math.min(1, steps.length - 1) };
  const done = Math.min(progress.total, Math.max(0, progress.done));
  return {
    title: SCENE_KINDS.includes(kind) ? tr("Накладываем текстуры") : tr("Собираем сцену"),
    hint: "",
    amount: trFill("{0} из {1}", done, progress.total),
    fraction: share(done, progress.total),
    steps,
    step: steps.length - 1,
  };
}

/** Слова петли эффекта, что качает свой ролик (`FxLoopStage` под шкуркой). */
export function loopWords({ kind, done = 0, total = 0 }) {
  const steps = stepsOf(kind);
  const fraction = share(done, total);
  return { title: loopTitle(), hint: "", amount: fraction === null ? "" : bytesText(done, total), fraction, steps, step: steps.length - 1 };
}
