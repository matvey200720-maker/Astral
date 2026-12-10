import { useEffect, useState } from "react";
import { onPlacePreviewProgress } from "../../../api.js";

/*
 * Ход загрузки места части для плашки окна предпросмотра (05.12.2026): Astral Desktop скачивает файлы части и разбирает их, это секунды и больше, и плашка «Загружаем живой предпросмотр»
 * без цифр от зависания не отличалась. Desktop шлёт окну, что просило, события `{ phase: "download" | "read", fraction, doneBytes, totalBytes }` (`place-preview.js`), здесь они
 * превращаются в слова: «МБ из МБ» пока качается и «Разбираем файлы» после. Модуль лёгкий — окно предпросмотра держит его в основном куске, виды грузятся лениво.
 */

const MEGABYTE = 1024 * 1024;

/** Слова хода из события Desktop: `{ key, done, total }` для «Загружаем файлы части: {done} МБ из {total} МБ», `{ key }` для разбора; `null` — показывать нечего. */
export function placeProgressWords(progress) {
  if (!progress) return null;
  if (progress.phase === "read") return { key: "read" };
  const total = Math.max(0, Number(progress.totalBytes) || 0);
  if (progress.phase !== "download" || !(total > 0)) return null;
  const done = Math.min(total, Math.max(0, Number(progress.doneBytes) || 0));
  /* Целые мегабайты: всего — вверх (не «0 МБ из 0 МБ» у мелочи), скачано — вниз (не «из 10 из 10» раньше конца). */
  const totalMb = Math.max(1, Math.ceil(total / MEGABYTE));
  return { key: "download", done: done >= total ? totalMb : Math.floor(done / MEGABYTE), total: totalMb, fraction: done / total };
}

/** Последнее событие хода, пока окно открыто; `null` — Desktop ничего не прислал (нет Desktop, часть из кэша). */
export function usePlaceProgress(active = true) {
  const [progress, setProgress] = useState(null);
  useEffect(() => {
    if (!active) return undefined;
    setProgress(null);
    return onPlacePreviewProgress((next) => setProgress(next && typeof next === "object" ? next : null));
  }, [active]);
  return progress;
}
