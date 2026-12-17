/*
 * Свои картинки значков карты при установке (16.12.2026, «менял или добавлял свои значки — они должны отображаться»).
 *
 * Окно «Большой карты» отдаёт картинки значков само (`world-map-game.js`, ссылки редактора). Карта, поставленная не из окна
 * (карточка в «Моих работах», корзина, код), ссылок не имеет: таблица картинок у такой заявки пуста, и значок оставался
 * штатным, а итог говорил «готово». Недостающее берётся из хранилища мастерской по записям проекта — тем же способом, что у
 * картинок мини-карты (`minimap.js`).
 */

import { normalizeBlipIcons } from "@modovik/vector-map/blip-icons";
import {
  getWorkshopAsset,
  workshopBlobBytes,
} from "../../../../components/desktop/workshop/workshop-assets.js";
import { tr } from "../../../../locales/ui.js";

const CHUNK = 0x8000;

function bytesToBase64(bytes) {
  let text = "";
  for (let at = 0; at < bytes.length; at += CHUNK)
    text += String.fromCharCode(...bytes.subarray(at, at + CHUNK));
  return btoa(text);
}

/* Картинка значка из хранилища по записи проекта: base64 или пусто (записи или файла нет). */
async function projectPicture(project, assetId) {
  const assets = Array.isArray(project?.assets) ? project.assets : [];
  const asset = assets.find((item) => item.id === assetId);
  if (!asset?.storageKey) return "";
  const blob = await getWorkshopAsset(asset.storageKey).catch(() => null);
  return blob ? bytesToBase64(await workshopBlobBytes(blob)) : "";
}

/**
 * Картинки работы: ключ → PNG base64. Сначала то, что отдало окно (`pictures` — функция или таблица), чего оно не отдало —
 * из проекта. Чего нет нигде — в ответе нет и ключа.
 * @param {{ wanted: string[], pictures?: Function|Record<string, string>|null, project?: object|null }} input
 */
export async function collectBlipPictures({
  wanted,
  pictures = null,
  project = null,
}) {
  if (!wanted.length) return {};
  const given =
    (typeof pictures === "function" ? await pictures() : pictures) || {};
  const found = {};
  for (const id of wanted) {
    const text =
      given[id] || (await projectPicture(project, id).catch(() => ""));
    if (text) found[id] = text;
  }
  return found;
}

/** Ошибка словами: каких значков не хватает своей картинки (номера через запятую). */
export function missingBlipPicturesError(work, missing) {
  const numbers = Object.entries(normalizeBlipIcons(work).icons)
    .filter(
      ([, edit]) => edit.mode === "picture" && missing.includes(edit.assetId),
    )
    .map(([number]) => number);
  const lead = tr(
    "Своей картинки значка нет на этом компьютере — выберите её заново в «Иконках»",
  );
  return new Error(`${lead}: ${numbers.join(", ")}`);
}
