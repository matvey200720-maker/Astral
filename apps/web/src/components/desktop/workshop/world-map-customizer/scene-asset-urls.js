// Какие файлы проекта нужны сцене большой карты и как их выдать ссылками.
// Окно редактора берёт список у `useAssetUrls`, установка без окна (карточка
// библиотеки, корзина, сборка) — у `readSceneAssetUrls`: у обеих одна таблица
// `id → адрес`, из неё сцена рисует картинки меток, эмблем и подложки, а
// установка читает свои картинки значков карты.
import { blipIconAssets } from "@modovik/vector-map/blip-icons";
import { getWorkshopAsset } from "../workshop-assets.js";

const NO_ASSETS = [];

// Идентификаторы ассетов, которые нужны сцене и панелям, без повторов и пустых
export function worldMapAssetIds({
  emblems,
  imageId,
  textureId,
  markers,
  blipWork,
}) {
  const lists = [
    (emblems?.items || []).map((item) => item.assetId),
    [imageId, textureId],
    (markers?.items || []).map((item) => item.iconAssetId),
    Object.values(markers?.categories || {}).map(
      (category) => category?.iconAssetId,
    ),
    blipIconAssets(blipWork),
  ];
  return [...new Set(lists.flat().filter(Boolean))];
}

// Файл ассета по записи проекта или null: не прочитался — картинки просто нет
async function readAssetFile(assets, id) {
  const key = assets.find((asset) => asset.id === id)?.storageKey;
  if (!key) return null;
  try {
    return (await getWorkshopAsset(key)) || null;
  } catch {
    return null;
  }
}

/*
 * Ссылки на картинки установки без окна: метки, эмблемы и свои значки карты.
 * Подложка и текстура сюда не входят: подложку установка берёт у обработчика
 * растра, а не из таблицы. `release` отзывает выданные ссылки.
 */
export async function readSceneAssetUrls(config, project) {
  const assets = project?.assets || NO_ASSETS;
  const ids = worldMapAssetIds({
    emblems: config?.emblems,
    markers: config?.markers,
    blipWork: config?.blipIcons,
  });
  const entries = await Promise.all(
    ids.map(async (id) => {
      const file = await readAssetFile(assets, id);
      return file ? [id, URL.createObjectURL(file)] : null;
    }),
  );
  const urls = Object.fromEntries(entries.filter(Boolean));
  return {
    urls,
    release() {
      Object.values(urls).forEach((href) => URL.revokeObjectURL(href));
    },
  };
}
