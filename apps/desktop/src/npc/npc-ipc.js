/*
 * Каналы редактора «NPC» (13.12.2026). Список и тело педа — чтение: игра и файлы человека не читаются в главном процессе, а в
 * потоке чтения игры (`npc-reads.js`). План собирает заплатки там же (`npc-package.js`), «Применить» и «Убрать из игры» идут под
 * предохранителем Legacy (игра закрыта, папка подтверждена, копии `update.rpf` в `mods` нет) и в рамке замка мастерской
 * (`WORKSHOP_APPLY_NPC`, `WORKSHOP_REMOVE_NPC` в `workshop-operations.js`). Каналы работают только там, где открыт редактор
 * (`npc-flag.js`): на beta и release они отвечают отказом.
 */

import { legacyRuntimeGuard } from "../legacy-runtime-guard.js";
import { createGameReader } from "../game-read-host.js";
import { createNpcService, gameBuildOf } from "./npc-service.js";
import { mergeInstalled, readInstalled } from "./npc-state.js";
import { npcAllowed } from "./npc-flag.js";

const DENIED = Object.freeze({
  ok: false,
  error: { code: "CHANNEL_DENIED", retryAfterSec: 0 },
});

export function registerNpcIpc({
  IPC,
  handleIpc,
  trusted,
  safeInput,
  installOptions,
  nativeContext,
  operations = null,
  runtimeGuard = legacyRuntimeGuard("NPC", "NPC"),
}) {
  const reads = (name) =>
    createGameReader(
      new URL("./npc-reads.js", import.meta.url).href,
      name,
      nativeContext,
    );
  const list = reads("listNpc");
  const read = reads("readNpc");
  const probe = reads("probeNpc");
  const animation = reads("readNpcAnimation");
  const track = reads("readNpcTrack");
  const build = createGameReader(
    new URL("./npc-package.js", import.meta.url).href,
    "buildNpcPackage",
    nativeContext,
  );
  const guarded = (handler) => (event, input) =>
    trusted(event, async () => {
      if (!npcAllowed()) return DENIED;
      return handler(safeInput(input));
    });

  handleIpc(
    IPC.NPC_LIST,
    guarded(async (input) => {
      const { stateDir } = await installOptions();
      const answer = await list(input, stateDir);
      const gameRoot = String(input?.gameRoot || "");
      return mergeInstalled(
        answer,
        await readInstalled(stateDir, gameRoot),
        await gameBuildOf(gameRoot),
      );
    }),
  );
  handleIpc(
    IPC.NPC_READ,
    guarded(async (input) => {
      const { stateDir } = await installOptions();
      return read(input, stateDir);
    }),
  );

  handleIpc(
    IPC.NPC_ANIMATION,
    guarded(async (input) => {
      const { stateDir } = await installOptions();
      return animation(input, stateDir);
    }),
  );

  handleIpc(
    IPC.NPC_TRACK,
    guarded(async (input) => {
      const { stateDir } = await installOptions();
      return track(input, stateDir);
    }),
  );

  let servicePromise;
  const service = () => {
    if (!servicePromise)
      servicePromise = installOptions().then(({ stateDir }) =>
        createNpcService({
          stateDir,
          build: (request) => build(request, stateDir),
          /* Запись заплаток идёт десятки секунд: без вестей кнопка молчит, и окно закрывают посреди записи. */
          onProgress: (status) => operations?.report(status),
        }),
      );
    return servicePromise;
  };
  const targetSizes = async (gameRoot, targets) => {
    const { stateDir } = await installOptions();
    return (await probe({ gameRoot, targets }, stateDir)).sizes;
  };

  handleIpc(
    IPC.WORKSHOP_PLAN_NPC,
    guarded(async (input) => (await service()).plan(input)),
  );
  handleIpc(
    IPC.WORKSHOP_APPLY_NPC,
    guarded(async (input) =>
      (await service()).apply(input, {
        assertRuntimeSafety: runtimeGuard.assertRuntimeSafety,
      }),
    ),
  );
  handleIpc(
    IPC.WORKSHOP_REMOVE_NPC,
    guarded(async (input) =>
      (await service()).remove(input, {
        assertRuntimeSafety: runtimeGuard.assertRuntimeSafety,
        probe: targetSizes,
      }),
    ),
  );
}
