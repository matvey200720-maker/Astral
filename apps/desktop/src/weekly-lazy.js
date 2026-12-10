/*
 * «Витрина недели» в главном процессе грузится по первому вызову: старт держит потолок исходников (`main-startup-imports.test.js`).
 * Клиент витрины (`weekly-client.js`) нужен, когда окно спросило витрину; моды витрины в каталоге окна — тем же механизмом, что
 * «Мои подарки» календаря (`advent-gifts.js`): личная страница каталога v2, видна только этому аккаунту, фильтр «Уникальные»,
 * запасная копия на диске с меткой аккаунта. Новой подписи у карточки нет (слово владельца 05.12: «без новых значков»), только
 * пометка `weeklyPick` — по ней окно находит тег «Витрина … · неделя N» и правило доступа.
 */
const WEEKLY_MODS_FILE = "cloud-weekly.json";

const weeklyMark = (mod) => ({ ...mod, weeklyPick: true, unique: true });

/** Подпись состояния, от которой зависит набор модов витрины в каталоге окна. */
const modsSignature = (state) =>
  JSON.stringify([
    state.week,
    state.current.boost.mods,
    state.current.support.mods,
    state.history.map((item) => item.mods),
  ]);

export function lazyWeeklyMods({ file = "", ...options }) {
  let made = null;
  const get = () =>
    (made ??= Promise.all([
      import("./advent-gifts.js"),
      import("./weekly-client.js"),
    ]).then(([gifts, client]) =>
      gifts.createAdventGifts({
        ...options,
        file: file ? file.replace(/[^\\/]+$/, WEEKLY_MODS_FILE) : "",
        path: client.WEEKLY_MODS_PATH,
        mark: weeklyMark,
        label: "витрина недели",
      }),
    ));
  return {
    mix: async (cloud) => {
      const mods = await get();
      await mods.settle();
      return mods.mix(cloud);
    },
    refresh: async () => (await get()).refresh(),
    clear: async () => (await get()).clear(),
  };
}

/** Клиент витрины; сменился набор открытых модов — моды витрины в каталоге окна спрашиваются заново. */
export function lazyWeeklyClient({ authenticatedJSON, onModsChange = null }) {
  let made = null;
  let signature = "";
  const get = () =>
    (made ??= import("./weekly-client.js").then((module) =>
      module.createWeeklyClient({
        authenticatedJSON,
        onState: (state) => {
          const next = modsSignature(state);
          if (next !== signature) {
            signature = next;
            onModsChange?.();
          }
        },
      }),
    ));
  return { state: async () => (await get()).state() };
}

/** Обработчик IPC витрины; без клиента (заглушки в тестах) ничего не регистрируется. */
export function registerWeeklyIpc({ IPC, handleIpc, trusted, weekly }) {
  if (!weekly) return;
  handleIpc(IPC.WEEKLY_STATE, (event) => trusted(event, () => weekly.state()));
}
