/*
 * Канал значков стволов из игры игрока (`weapon-icons-read.js`): набор из кэша приложения, а нет его — счёт в потоке.
 *
 * Свой ленивый модуль, а не часть `gunpack-ipc.js`: окно спрашивает значки само, и первый вопрос грузил весь модуль ганпаков,
 * одежды и тату на главном потоке (455 файлов и 7,3 МБ исходников сверх старта, с sharp; счёт 03.12.2026) — в отчётах игроков
 * главный процесс в это время не отвечал секундами. Самому ответу нужны кэш на диске и поток счёта.
 */
import { readWeaponIcons } from "./weapon-icons-read.js";

export function registerWeaponIconsIpc({ IPC, handleIpc, trusted, safeInput, installOptions }) {
  handleIpc(IPC.WORKSHOP_READ_WEAPON_ICONS, (event, input) =>
    trusted(event, async () => {
      const { stateDir } = await installOptions();
      return readWeaponIcons(safeInput(input), stateDir);
    }),
  );
}
