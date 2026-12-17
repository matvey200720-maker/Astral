/*
 * Проводка «Вернуть» на плашке и «Переустановить» у строки Библиотеки к оболочке (16.12.2026). Вынесено из `DesktopShell.jsx`:
 * потолок строк оболочки не растёт, а сама логика живёт в `hooks/useCheckRemoved.js` и `reinstall-plan.js`.
 */

/**
 * @param {{
 *   checkRemoval: ReturnType<typeof import("../../hooks/useCheckRemoved.js").useCheckRemoved>,
 *   game: { id: string } | null,
 *   mods: Array<{ id: string, name?: string }>,
 *   installOnce: (mod: object) => unknown,
 *   prepareGame: (game: object, options?: object) => Promise<unknown>,
 *   syncInstalledProfile: () => Promise<unknown>,
 *   vanillaGuardBlocks: () => boolean,
 * }} deps
 */
export function useLibraryReinstall({
  checkRemoval,
  game,
  mods,
  installOnce,
  prepareGame,
  syncInstalledProfile,
  vanillaGuardBlocks,
}) {
  /* Каталог для возврата: имя мода и «поставить заново из каталога», если его слоёв в хранилище нет. */
  checkRemoval.catalogRef.current = {
    nameOf: (modId) => mods.find((mod) => mod.id === modId)?.name || "",
    has: (modId) => mods.some((mod) => mod.id === modId),
    install: (modId) => {
      const mod = mods.find((item) => item.id === modId);
      if (mod) void installOnce(mod);
    },
  };
  const prepare = async () => {
    if (game) await prepareGame(game, { force: true });
  };
  return {
    /* Лаунчер откатил update.rpf (Т-98): подготовка пересобирает слой Astral на вернувшемся файле, потом «Установить снова» возвращает снятые моды и работы; статус архива хук снимает до подготовки. */
    restoreGame: () =>
      checkRemoval.reinstall({
        prepare: async () => {
          await prepare();
          await syncInstalledProfile().catch(() => {});
        },
      }),
    /* «Переустановить» у строки: те же подготовка и возврат, но только вещи этой строки. */
    reinstallRow: async (units) => {
      if (vanillaGuardBlocks()) return;
      await checkRemoval.reinstall({ only: units, prepare });
    },
  };
}
