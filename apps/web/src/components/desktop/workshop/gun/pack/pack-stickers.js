/*
 * Наклейки ствола на кадре доски «Ганпак» (мастерская = игра). Наклейку печатает сцена редактора по геометрии модели
 * (`bakeSticker`), отпечаток живёт в памяти окна (`sticker-prints.js`). Кадр доски обычно — снимок студии вместе с наклейками
 * (`savePackPaint`), но правка вне редактора («Всё сразу» → «Перекрасить») меняет черновик, и доска запекает его заново
 * (`bakeOutfitDraft`): без отпечатков наклейки пропадали, хотя в игру они едут (установка идёт через студию).
 *
 * Поэтому при уходе из ствола отпечатки его наклеек ложатся в хранилище картинок мастерской рядом с кадром покраски, а запекание
 * доски берёт их под своим именем модели (`lendStickerPrints`): из памяти окна, иначе из хранилища — только того же вида наклейки
 * (`stickerBakeKey`) и той же модели ствола.
 */

import {
  deleteWorkshopAsset,
  getWorkshopAsset,
  listWorkshopAssetKeys,
  putWorkshopAsset,
} from "../../workshop-assets.js";
import {
  rememberStickerPrint,
  stickerBakeKey,
  stickerPrintOf,
  stickerPrintedUnder,
} from "../sticker-prints.js";

const INDEX_KEY = "astral.gun-pack-stickers.v1";
const filePrefix = (slot) => `gun-pack-sticker:${slot}:`;
const fileKey = (slot, id, material) =>
  `${filePrefix(slot)}${encodeURIComponent(id)}:${encodeURIComponent(material)}`;

function readIndex(storage) {
  try {
    const value = JSON.parse(storage?.getItem(INDEX_KEY) || "null");
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : {};
  } catch {
    return {};
  }
}

function writeIndex(value, storage) {
  try {
    storage?.setItem(INDEX_KEY, JSON.stringify(value));
  } catch {
    /* хранилище закрыто — отпечатки проживут до закрытия окна */
  }
}

function blobOf(canvas) {
  if (typeof canvas?.toBlob === "function")
    return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
  if (typeof canvas?.convertToBlob === "function")
    return canvas
      .convertToBlob({ type: "image/webp", quality: 0.9 })
      .catch(() => null);
  return Promise.resolve(null);
}

/** Отпечатки наклеек черновика, что есть в памяти окна: `[{ id, key, byMaterial }]`. */
export function stickerPrintsOfProject(project) {
  const out = [];
  for (const sticker of project?.stickers || []) {
    const print = stickerPrintOf(sticker);
    if (print?.byMaterial?.size)
      out.push({
        id: sticker.id,
        key: print.key,
        byMaterial: print.byMaterial,
      });
  }
  return out;
}

/** Подпись набора: какая модель и какие наклейки в каком виде — тот же набор второй раз не пишется. */
export const stickerSetStamp = (model, entries) =>
  JSON.stringify([model || "", entries.map((entry) => [entry.id, entry.key])]);

/** Подпись записанного набора ствола; пусто — ничего не записано. */
export function savedStickerStamp(slot, storage = globalThis.localStorage) {
  const record = readIndex(storage)[slot];
  return record ? stickerSetStamp(record.model, record.stickers || []) : "";
}

async function dropFiles(slot) {
  for (const key of await listWorkshopAssetKeys(filePrefix(slot)))
    await deleteWorkshopAsset(key).catch(() => {});
}

/** Записать отпечатки наклеек ствола (`entries` пуст — убрать записанные). `model` — модель доски (`jobOf(slot).key`). */
export async function savePackStickers(
  slot,
  model,
  entries,
  storage = globalThis.localStorage,
) {
  await dropFiles(slot);
  const stickers = [];
  for (const { id, key, byMaterial } of entries) {
    const materials = [];
    for (const [material, canvas] of byMaterial) {
      const blob = await blobOf(canvas);
      if (!blob) continue;
      await putWorkshopAsset(fileKey(slot, id, material), blob);
      materials.push(material);
    }
    if (materials.length) stickers.push({ id, key, materials });
  }
  const all = readIndex(storage);
  if (stickers.length) all[slot] = { model: model || "", stickers };
  else delete all[slot];
  writeIndex(all, storage);
}

export async function forgetPackStickers(
  slot,
  storage = globalThis.localStorage,
) {
  const all = readIndex(storage);
  if (slot in all) {
    delete all[slot];
    writeIndex(all, storage);
  }
  await dropFiles(slot);
}

async function canvasOf(blob) {
  const bitmap = await createImageBitmap(blob, {
    colorSpaceConversion: "none",
  });
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  return canvas;
}

/** Записанные отпечатки ствола той же модели: `Map<id наклейки, { key, byMaterial }>`; неполный набор наклейки не отдаётся. */
export async function readPackStickers(
  slot,
  model,
  storage = globalThis.localStorage,
) {
  const out = new Map();
  const record = readIndex(storage)[slot];
  if (!record || record.model !== (model || "")) return out;
  for (const { id, key, materials = [] } of record.stickers || []) {
    const byMaterial = new Map();
    for (const material of materials) {
      const blob = await getWorkshopAsset(fileKey(slot, id, material)).catch(
        () => null,
      );
      if (!blob) {
        byMaterial.clear();
        break;
      }
      byMaterial.set(material, await canvasOf(blob));
    }
    if (byMaterial.size) out.set(id, { key, byMaterial });
  }
  return out;
}

/**
 * Отпечатки наклеек черновика — под своим именем модели доски, чтобы запекание (`bakeOutfitDraft` → `outfitStickerLayers`) их
 * нашло: ответ — это имя (подставить в `modelId` черновика на время запекания), пусто — видимых наклеек нет.
 */
export async function lendStickerPrints(
  slot,
  project,
  model,
  read = readPackStickers,
) {
  const stickers = (project?.stickers || []).filter(
    (sticker) => sticker?.id && sticker.visible !== false,
  );
  if (!stickers.length) return "";
  const owner = `gun-pack\n${slot}\n${model || ""}`;
  let stored = null;
  for (const sticker of stickers) {
    if (stickerPrintedUnder(owner, sticker)) continue;
    const kept = stickerPrintOf(sticker);
    if (kept) {
      rememberStickerPrint(owner, sticker, kept.key, kept.byMaterial);
      continue;
    }
    stored ||= await read(slot, model).catch(() => new Map());
    const saved = stored.get(sticker.id);
    if (saved && saved.key === stickerBakeKey(sticker))
      rememberStickerPrint(owner, sticker, saved.key, saved.byMaterial);
  }
  return owner;
}
