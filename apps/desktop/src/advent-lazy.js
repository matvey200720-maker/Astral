/*
 * Адвент в главном процессе грузится по первому вызову: старт держит потолок исходников (`main-startup-imports.test.js`).
 * Клиент календаря (`advent-client.js`) нужен, когда окно спросило календарь, «мои подарки» (`advent-gifts.js`) — когда
 * пришёл каталог.
 */
export function lazyAdventClient(options) {
  let made = null;
  const get = () => (made ??= import("./advent-client.js").then((module) => module.createAdventClient(options)));
  const call = (name) => async (...args) => (await get())[name](...args);
  return { state: call("state"), claim: call("claim"), event: call("event") };
}

export function lazyAdventGifts(options) {
  let made = null;
  const get = () => (made ??= import("./advent-gifts.js").then((module) => module.createAdventGifts(options)));
  return {
    /* Сначала — чьи подарки (свои поднимаются с диска): первый же каталог после перезапуска несёт забранный приз. */
    mix: async (cloud) => {
      const gifts = await get();
      await gifts.settle();
      return gifts.mix(cloud);
    },
    refresh: async () => (await get()).refresh(),
    /* Выход человека: копия с диска стирается и тогда, когда подарки в этом запуске не спрашивались. */
    clear: async () => (await get()).clear(),
  };
}

/** Обработчики IPC календаря; без клиента (заглушки в тестах) ничего не регистрируется. */
export function registerAdventIpc({ IPC, handleIpc, trusted, advent }) {
  if (!advent) return;
  handleIpc(IPC.ADVENT_STATE, (event) => trusted(event, () => advent.state()));
  handleIpc(IPC.ADVENT_CLAIM, (event, input) => trusted(event, () => advent.claim(input)));
  handleIpc(IPC.ADVENT_EVENT, (event, input) => trusted(event, () => advent.event(input)));
}
