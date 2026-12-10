/*
 * Лист из словаря штатного типа: у штатной вещи, чей архетип объявляет словарь с другим именем (ловушка насекомых — `prop_garden_decco_03`), и у модели пака,
 * что в игре стоит вместо штатной с тем же именем (дверь тюрьмы: пак кладёт свою модель, а типа ей не даёт). Листы берутся из словаря этого типа и его
 * родительских словарей. Тип лежит в файлах типов папки штатной модели — но не обязательно старшей её копии: правка дополнения кладёт только модель.
 *
 * Здесь же родители словаря, который называет любой тип вещи, и набора тоже (тоннель: `sc1_rd_road`, а листы — выше по родству): игра идёт по ним вверх.
 *
 * Нужен только после того, как прежняя цепочка листа ничего не нашла, поэтому всё читается лениво, по разу на имя модели.
 */

import { joaat } from "./meta.js";

const stemOf = (file) =>
  file
    .slice(file.lastIndexOf("/") + 1)
    .replace(/\.[^.]+$/, "")
    .toLowerCase();

/**
 * `modelAt(хеш)` — адрес штатной модели или `null`; `copiesAt(хеш)` — адреса всех её копий, старшая первой; `list(папка)` и `read(адрес)` — чтение архивов игры; `readTypes(байты)` — разбор файла типов;
 * `sheetAddress(хеш)` — адрес словаря (свой у пака старше штатного); `loadParents()` — `Map` словарь → родительский словарь (имена).
 */
export function createGameTypeSheets({
  modelAt,
  copiesAt = null,
  list,
  read,
  readTypes,
  sheetAddress,
  loadParents,
}) {
  const memo = new Map();
  /* Словарь, который называет штатный тип модели (хеш), по имени модели: свой файл модели для правки её листов на месте (`scene.js`, `stockShared`). */
  const typeTxd = new Map();
  let parents = null;
  const parentsByHash = () => {
    parents ||= loadParents().then(
      (named) =>
        new Map(
          [...named].map(([child, parent]) => [
            joaat(child) >>> 0,
            joaat(parent) >>> 0,
          ]),
        ),
    );
    return parents;
  };

  /* Адреса словарей от `first` вверх по родству; словаря в игре нет — цепочка идёт дальше. */
  async function chainFrom(first) {
    const parentOf = await parentsByHash();
    const chain = [];
    const seen = new Set();
    for (
      let txd = first >>> 0;
      txd && !seen.has(txd);
      txd = parentOf.get(txd) || 0
    ) {
      seen.add(txd);
      const at = sheetAddress(txd);
      if (at) chain.push(at);
    }
    return chain;
  }

  /* Только то, что выше: сам словарь типа прежняя цепочка уже смотрела. */
  async function ancestors(txd) {
    if (!txd) return [];
    return chainFrom((await parentsByHash()).get(txd >>> 0) || 0);
  }

  /* Файлы типов папки и их разбор — по разу на папку и на файл (находка ведущей 04.12, 9: прежде файлы типов папки читались и разбирались для каждой модели). */
  const folderTypes = new Map();
  const typesIn = (folder) => {
    if (!folderTypes.has(folder))
      folderTypes.set(
        folder,
        Promise.resolve()
          .then(() => list(folder))
          .then((items) =>
            (items || []).filter((item) => /\.ytyp$/i.test(item)).sort(),
          )
          .catch(() => []),
      );
    return folderTypes.get(folder);
  };
  const archetypes = new Map();
  const archetypesOf = (file) => {
    if (!archetypes.has(file))
      archetypes.set(
        file,
        Promise.resolve()
          .then(() => read(file))
          .then((bytes) => (bytes ? readTypes(bytes).archetypes : []))
          .catch(() => []),
      );
    return archetypes.get(file);
  };

  async function find(stem) {
    const hash = joaat(stem) >>> 0;
    const model = modelAt(hash);
    if (!model || !list) return [];
    const folders = new Set(
      [model, ...(copiesAt?.(hash) || [])].map((at) =>
        at.slice(0, at.lastIndexOf("/")),
      ),
    );
    const files = [];
    for (const folder of folders) files.push(...(await typesIn(folder)));
    for (const file of files) {
      const found = (await archetypesOf(file)).find(
        (item) => item.name >>> 0 === hash || item.assetName >>> 0 === hash,
      );
      if (found) {
        typeTxd.set(stem, found.textureDictionary >>> 0);
        return chainFrom(found.textureDictionary);
      }
    }
    return [];
  }

  function dictionaries(address) {
    const stem = stemOf(address);
    if (!memo.has(stem))
      memo.set(
        stem,
        find(stem).catch(() => []),
      );
    return memo.get(stem);
  }

  return {
    /** Адреса словарей штатного типа модели `address`, ближний первым; пусто — штатной модели с таким именем нет или тип не нашёлся. */
    dictionaries,
    /** Адрес словаря, который называет сам штатный тип модели `address` (без родителей), или `null`. */
    async typeDictionary(address) {
      await dictionaries(address);
      const txd = typeTxd.get(stemOf(address));
      return txd ? sheetAddress(txd) || null : null;
    },
    /**
     * Словарь с листом после промаха прежней цепочки или `null`; `has(адрес)` — есть ли в нём лист. `txd` — словарь, названный типом вещи, `pack` — модель
     * набора. У модели игры сначала родители `txd`, потом словари штатного типа с её именем; у модели набора штатный тип, как и прежде, раньше.
     */
    async later({ address, txd, pack }, has) {
      const own = () => ancestors(txd).catch(() => []);
      const stock = () => dictionaries(address);
      for (const chain of pack ? [stock, own] : [own, stock])
        for (const dictionary of await chain())
          if (await has(dictionary)) return dictionary;
      return null;
    },
  };
}
