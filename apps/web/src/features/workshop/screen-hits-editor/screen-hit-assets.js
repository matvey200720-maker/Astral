/*
 * Своя картинка следа после корзинки (V1, альфа 156). Квадрат лежит в хранилище мастерской под отпечатком
 * (`screen-hit-pictures.js`), и держать его может не только открытый проект: сохранённая работа («Мои работы», в том
 * числе сжатым снимком) и запись установки (что стоит в игре). Держит хоть одно место — файл остаётся; не держит никто —
 * уходит из хранилища.
 */
import { SCREEN_HITS_INSTALL_KEY } from "../install-queue/tasks/screen-hits.js";
import { WORKS_KEY, unpackWorkState } from "../works/workshop-works.js";
import { deleteScreenHitPicture } from "./screen-hit-pictures.js";

const storedText = (storage, key) => {
  try {
    return storage?.getItem?.(key) ?? "";
  } catch {
    return "";
  }
};

/** Держит ли картинку `asset` что-то, кроме открытого проекта: работа (и её сжатый снимок) или запись установки. */
export function screenHitAssetHeld(asset, storage = globalThis.localStorage) {
  if (!asset) return false;
  const works = storedText(storage, WORKS_KEY);
  if (works.includes(asset)) return true;
  if (storedText(storage, SCREEN_HITS_INSTALL_KEY).includes(asset)) return true;
  try {
    return (JSON.parse(works)?.works || []).some(
      ({ state }) =>
        typeof state === "string" &&
        String(unpackWorkState(state) ?? "").includes(asset),
    );
  } catch {
    /* испорченный список работ: ссылок из него не берём */
    return false;
  }
}

/**
 * Убрать из хранилища квадраты `assets`, которые не держит ни открытый проект (`keep` — его картинка сейчас: вернули
 * отменой или загрузили ту же), ни другое место. Отдаёт убранные отпечатки.
 */
export async function sweepScreenHitAssets(
  assets,
  keep = "",
  storage = globalThis.localStorage,
) {
  const gone = [];
  for (const asset of new Set(assets)) {
    if (!asset || asset === keep || screenHitAssetHeld(asset, storage))
      continue;
    try {
      await deleteScreenHitPicture(asset);
      gone.push(asset);
    } catch {
      /* не удалилось — останется лишний файл, работе это не мешает */
    }
  }
  return gone;
}
