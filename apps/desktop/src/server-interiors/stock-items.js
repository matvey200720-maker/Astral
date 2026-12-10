/*
 * «Интерьеры серверов» — штатная вещь игры для своей копии (01.12): у вещи в паке нет модели — модель, листы и архетип берутся из игры человека (только чтение).
 *
 *   • модель — по оглавлению игры (`openGameNames().modelAt`); составная модель `.yft` пока не копируется (`{ reason: "fragment" }`);
 *   • архетип — из файлов типов папки модели и всех её копий, как у листов кадра (`game-type-sheets.js`): рамка, флаги, дальности, физика;
 *   • листы — словарь типа (сначала его чёткая пара `+hi`), словарь с именем модели, родители словаря по родству игры и общий словарь детализации `mapdetail`.
 *
 * Ничего из игры не пишется на диск здесь: байты уходят сборщику копии, в пакет — только перекрашенная копия.
 */

import path from "node:path";
import { createGameReader } from "../game-archive-reader.js";
import { openGameNames } from "../project-interiors/game-names.js";
import { joaat, readMapTypes } from "../project-interiors/meta.js";

const baseName = (address) =>
  String(address)
    .slice(String(address).lastIndexOf("/") + 1)
    .toLowerCase();
const stemOf = (address) => baseName(address).replace(/\.[^.]+$/, "");

/* Родство словарей листов: словарь → родитель, по хешам имён. */
async function defaultParents() {
  const [{ WORLD_TXD_PARENTS }, { parseTxdParents }] = await Promise.all([
    import("../world-place-table.js"),
    import("../world-place-rules.js"),
  ]);
  return parseTxdParents(WORLD_TXD_PARENTS);
}

/**
 * `{ item(хеш имени архетипа), close() }`. `item` — `{ file, dictionaries, read(имя), archetype }`, `{ reason: "fragment" }` или `null` (штатной модели или её
 * архетипа в игре нет). Чтение открывается на первом вопросе. `tools.openNames`, `tools.openReader`, `tools.readTypes`, `tools.loadParents` — подмены для тестов.
 */
export async function openStockItems(
  gameRoot,
  { keys = null, directory, tools = {} } = {},
) {
  let opened = null;
  const open = () =>
    (opened ||= (async () => {
      const names = await (tools.openNames || openGameNames)(gameRoot, {
        keys,
        cacheFile: path.join(directory, "game-names.json"),
      });
      const reader = await (tools.openReader || createGameReader)(
        gameRoot,
        keys,
      );
      const parents = new Map(
        [...(await (tools.loadParents || defaultParents)())].map(
          ([child, parent]) => [joaat(child) >>> 0, joaat(parent) >>> 0],
        ),
      );
      return { names, reader, parents, types: new Map() };
    })().catch(() => null));

  const readTypes = tools.readTypes || readMapTypes;

  /* Архетип штатной модели: файлы типов папок всех её копий. */
  async function archetypeOf({ names, reader, types }, hash, address) {
    const folders = new Set(
      [address, ...(names.modelCopies?.(hash) || [])].map((at) =>
        at.slice(0, at.lastIndexOf("/")),
      ),
    );
    for (const folder of folders)
      for (const file of (await reader.list(folder).catch(() => []))
        .filter((item) => /\.ytyp$/i.test(item))
        .sort()) {
        if (!types.has(file))
          types.set(
            file,
            await reader
              .read(file)
              .then((bytes) => (bytes ? readTypes(bytes).archetypes : []))
              .catch(() => []),
          );
        const found = types
          .get(file)
          .find((item) => !item.mlo && item.name >>> 0 === hash);
        if (found) return found;
      }
    return null;
  }

  /*
   * Адреса словарей листов, ближний первым: `own` — чёткая пара словаря типа, сам он, словарь с именем модели; `shared` — родители словаря типа и
   * общий словарь детализации: их листы носят многие модели игры.
   */
  function dictionaryKinds({ names, parents }, archetype, stem) {
    const own = new Map();
    const shared = new Map();
    const add = (into, hash) => {
      const at = hash ? names.sheetAt(hash >>> 0) : null;
      if (at && !own.has(baseName(at)) && !shared.has(baseName(at)))
        into.set(baseName(at), at);
    };
    const txd = archetype.textureDictionary >>> 0;
    const typed = txd ? names.sheetAt(txd) : null;
    if (typed) add(own, joaat(`${stemOf(typed)}+hi`));
    add(own, txd);
    add(own, joaat(stem));
    const seen = new Set();
    for (
      let parent = parents.get(txd) || 0;
      parent && !seen.has(parent);
      parent = parents.get(parent) || 0
    ) {
      seen.add(parent);
      add(shared, parent);
    }
    /* Общий словарь детализации игра грузит для всех моделей, словарь типа его не называет (`env_noise_concrete` у стула казино). */
    add(shared, joaat("mapdetail"));
    return { own, shared };
  }
  function dictionariesOf(game, archetype, stem) {
    const { own, shared } = dictionaryKinds(game, archetype, stem);
    return new Map([...own, ...shared]);
  }

  return {
    async item(hash) {
      const game = await open();
      if (!game) return null;
      const name = hash >>> 0;
      const address = game.names.modelAt(name);
      if (!address) return null;
      if (/\.yft$/i.test(address)) return { reason: "fragment" };
      if (!/\.ydr$/i.test(address)) return null;
      const archetype = await archetypeOf(game, name, address);
      if (!archetype) return null;
      const file = baseName(address);
      const dictionaries = dictionariesOf(game, archetype, stemOf(address));
      const addresses = new Map([[file, address], ...dictionaries]);
      return {
        file,
        dictionaries: [...dictionaries.keys()],
        read: async (wanted) => {
          const at = addresses.get(String(wanted).toLowerCase());
          return at ? game.reader.read(at) : null;
        },
        archetype,
      };
    },
    /**
     * Файлы листов штатной модели для правки её листов на месте (ТЗ владельца 03.12.2026, п. 2 ведущей: без копии модели и без `.ytyp`):
     * `{ own, shared, read(имя) }`. `own` — сама модель `.ydr` или `.yft` (вшитые листы: у бутылок бара и камер казино они в `.yft`, кадр 04.12) и свои
     * словари (`dictionaryKinds`); `shared` — родители и `mapdetail`, их листы не правятся. Копии модели здесь нет: составная модель лишь перезаписывается
     * с перекрашенными вшитыми листами, как `.yft` пака, и проходит сторож строения. `null` — модели или архетипа в игре нет.
     */
    async sheetsOf(hash) {
      const game = await open();
      if (!game) return null;
      const name = hash >>> 0;
      const address = game.names.modelAt(name);
      if (!address || !/\.(ydr|yft)$/i.test(address)) return null;
      const archetype = await archetypeOf(game, name, address);
      if (!archetype) return null;
      const { own, shared } = dictionaryKinds(game, archetype, stemOf(address));
      const file = baseName(address);
      const addresses = new Map([[file, address], ...own, ...shared]);
      return {
        own: [file, ...own.keys()],
        shared: [...shared.keys()],
        read: async (wanted) => {
          const at = addresses.get(String(wanted).toLowerCase());
          return at ? game.reader.read(at) : null;
        },
      };
    },
    async close() {
      const game = opened ? await opened : null;
      await game?.reader.close?.();
    },
  };
}
