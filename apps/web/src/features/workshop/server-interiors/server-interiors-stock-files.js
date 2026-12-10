/*
 * «Интерьеры серверов»: файлы игры листов штатных вещей (04.12.2026, находки ведущей 1 и 7 к перекраске штатных вещей). Правка листа держится по имени
 * листа, а установке нужен файл: прежде она читала все свои файлы всех штатных моделей помещения (сотни разборов в казино) и красила одноимённый лист
 * в любом из них. Сцена знает файл каждого листа кадра (`asset.textures[…].game`, его ставит `recolor-shops-scene.js`), поэтому окно пишет у правки
 * листа штатной вещи `files` — свои файлы штатных моделей, где лист лежит (`climb-contract/recolor/server-interiors/work.js`, `normalizeSheetFiles`).
 * Листы общих словарей игры (`stockShared`: родитель словаря типа, `mapdetail`) сюда не входят: установка их не ставит.
 */

/* Имя файла без архива и пути: адрес сцены — «архив:путь/файл». */
const fileOf = (address) => {
  const text = String(address || "");
  return text
    .slice(
      Math.max(
        text.lastIndexOf("/"),
        text.lastIndexOf(":"),
        text.lastIndexOf("\\"),
      ) + 1,
    )
    .toLowerCase();
};

/**
 * Лист → свои файлы игры у штатных вещей сцены (`asset.parts[].own === false`), `Map<имя листа, Set<файл>>`. Наложения, грязь, зеркала, листы без файла
 * игры и листы общих словарей не берутся. Общая сцена (все помещения разом) — файлы всего интерьера, выборка помещения — только его.
 */
export function stockSheetFiles(asset) {
  const files = new Map();
  const stock = new Set(
    (asset?.parts || [])
      .filter((part) => part?.own === false)
      .map((part) => part.entity),
  );
  if (!stock.size) return files;
  const materials = asset.materials || [];
  for (const mesh of asset.meshes || []) {
    if (!stock.has(mesh?.entity)) continue;
    const material = materials[mesh.material];
    const name = String(material?.name || "").toLowerCase();
    if (
      !name ||
      material.decal ||
      material.dirt ||
      material.mirror ||
      material.texture == null
    )
      continue;
    const entry = asset.textures?.[material.texture];
    if (!entry?.game || entry.stockShared) continue;
    const file = fileOf(entry.game);
    if (!file) continue;
    if (!files.has(name)) files.set(name, new Set());
    files.get(name).add(file);
  }
  return files;
}

/**
 * Правки листов слоя после обновления (`after`) с файлами штатных вещей: у листа, что это обновление поменяло и что носят штатные вещи сцены (`filesOf` —
 * `stockSheetFiles`), `files` дополняется их файлами; прежние файлы (другие помещения интерьера) остаются. Листы, которых обновление не трогало, — как были:
 * работа не меняется сама. Ничего не добавилось — тот же объект.
 */
export function withStockFiles(before, after, filesOf) {
  if (!filesOf?.size || !after || typeof after !== "object") return after;
  let next = null;
  for (const [name, edit] of Object.entries(after)) {
    if (!edit || typeof edit !== "object" || before?.[name] === edit) continue;
    const found = filesOf.get(name);
    if (!found?.size) continue;
    const known = Array.isArray(edit.files) ? edit.files : [];
    const merged = [...new Set([...known, ...found])].sort();
    if (
      merged.length === known.length &&
      merged.every((file, at) => file === known[at])
    )
      continue;
    (next ||= { ...after })[name] = { ...edit, files: merged };
  }
  return next || after;
}
