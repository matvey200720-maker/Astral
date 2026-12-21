/*
 * Каналы строки «В игре остались изменения, которых нет в библиотеке» (Библиотека, 20.12.2026):
 *
 *   PACK_LEFTOVERS_STATUS  — какие паки игры отличаются от штатных и не записаны в Astral (в потоке, быстро после первой сверки);
 *   PACK_LEFTOVERS_RESTORE — «Вернуть штатные»: найденное во второй папке возвращается из оригинала (только при закрытой игре);
 *   PACK_LEFTOVERS_VERIFY  — открыть проверку файлов магазином для паков, которые вернуть может только он.
 *
 * Устройство и границы — `pack-leftover-service.js`.
 */

import { readBetaBuildConfig } from "../beta/build-config.js";
import { createPackLeftovers } from "./pack-leftover-service.js";

/**
 * Один экземпляр на процесс: память отпечатков паков общая у окна и у «Вернуть игру». Описи штатной игры сверяются так же строго, как у «Сбросить GTA до стандартной»:
 * сборка с подписью оглавления (`stockIndexSigned`) чужой оглавлением не верит.
 */
let shared = null;
export const getPackLeftovers = ({ app, shell = null, ...deps }) =>
  (shared ||= createPackLeftovers({
    ...deps,
    shell,
    userDataDir: () => app.getPath("userData"),
    indexSignatureRequired: () =>
      readBetaBuildConfig({ app }).stockIndexSigned === true,
  }));

export function registerPackLeftoversIpc({
  IPC,
  handleIpc,
  trusted,
  safeInput,
  app,
  shell,
  findGame,
  gameProcessRunning,
  discover,
  installOptions,
}) {
  const service = getPackLeftovers({
    app,
    shell,
    findGame,
    discover,
    installOptions,
    gameProcessRunning,
  });
  service.attachShell(shell);
  const idOf = (input) => String(safeInput(input).targetId || "");

  handleIpc(IPC.PACK_LEFTOVERS_STATUS, (event, input) =>
    trusted(event, async () => service.status(idOf(input))),
  );
  handleIpc(IPC.PACK_LEFTOVERS_RESTORE, (event, input) =>
    trusted(event, async () => service.restore(idOf(input))),
  );
  handleIpc(IPC.PACK_LEFTOVERS_VERIFY, (event, input) =>
    trusted(event, async () => service.verify(idOf(input))),
  );
}
