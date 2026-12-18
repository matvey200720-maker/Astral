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
import { npcAllowed, npcOwnAllowed } from "./npc-flag.js";
import { createOwnModelService } from "./custom/custom-service.js";
import { onHibernate } from "../hibernation-hooks.js";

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
  dialog = null,
  /* Тяжёлая работа «Своей модели» — поток пула; проверки подставляют свой запуск. */
  ownRun = (name, payload, options) =>
    import("../heavy-work.js").then(({ heavyWork }) =>
      heavyWork.run(name, payload, options),
    ),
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
  const frame = reads("readNpcFrame");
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
  /* Электрон передаёт окну только текст ошибки, а `code` теряет. Код отказа едет началом текста
     (`NPC_MISSING: …`): слова по нему пишет окно на языке человека — для чтения `npc-editor/npc-read-text.js`, для
     плана, «Применить» и «Убрать из игры» `npc-editor/npc-install-text.js` (15.12.2026). Русский текст главного
     процесса до человека не доходит. */
  const withRefusalCode = (handler) => async (input) => {
    try {
      return await handler(input);
    } catch (error) {
      const code = String(error?.code || "");
      if (!/^NPC_[A-Z_]+$/.test(code)) throw error;
      throw Object.assign(new Error(`${code}: ${error?.message ?? ""}`), {
        code,
      });
    }
  };

  handleIpc(
    IPC.NPC_LIST,
    guarded(
      withRefusalCode(async (input) => {
        const { stateDir } = await installOptions();
        const answer = await list(input, stateDir);
        const gameRoot = String(input?.gameRoot || "");
        return mergeInstalled(
          answer,
          await readInstalled(stateDir, gameRoot),
          await gameBuildOf(gameRoot),
        );
      }),
    ),
  );
  handleIpc(
    IPC.NPC_READ,
    guarded(
      withRefusalCode(async (input) => {
        const { stateDir } = await installOptions();
        return read(input, stateDir);
      }),
    ),
  );

  handleIpc(
    IPC.NPC_ANIMATION,
    guarded(
      withRefusalCode(async (input) => {
        const { stateDir } = await installOptions();
        return animation(input, stateDir);
      }),
    ),
  );

  handleIpc(
    IPC.NPC_TRACK,
    guarded(
      withRefusalCode(async (input) => {
        const { stateDir } = await installOptions();
        return track(input, stateDir);
      }),
    ),
  );

  let servicePromise;
  const service = () => {
    if (!servicePromise)
      servicePromise = installOptions().then(({ stateDir }) =>
        createNpcService({
          stateDir,
          build: async (request) =>
            build(await withOwnModels(request), stateDir),
          /* Запись заплаток идёт десятки секунд: без вестей кнопка молчит, и окно закрывают посреди записи. */
          onProgress: (status) => operations?.report(status),
        }),
      );
    return servicePromise;
  };
  /* «Своя модель» (17.12.2026): подготовленные части и лист цвета лежат только в памяти этого процесса — к сборке в потоке
     чтения игры они едут вместе с запросом. Не подготовлено (окно перезапускали, память освободили) — отказ с кодом. */
  const withOwnModels = async (request) => {
    const asked = Object.entries(request?.project?.models || {})
      .filter(([, entry]) => entry?.own === true)
      .map(([id]) => id);
    if (!asked.length) return request;
    const ready = await ownService();
    const own = {};
    for (const id of asked) {
      const payload = ready.payload(id, request.gameRoot);
      if (!payload)
        throw Object.assign(
          new Error("Своя модель не подготовлена: выберите файл заново."),
          { code: "NPC_OWN_NONE" },
        );
      own[id] = payload;
    }
    return { ...request, own };
  };
  const targetSizes = async (gameRoot, targets) => {
    const { stateDir } = await installOptions();
    return (await probe({ gameRoot, targets }, stateDir)).sizes;
  };

  handleIpc(
    IPC.WORKSHOP_PLAN_NPC,
    guarded(withRefusalCode(async (input) => (await service()).plan(input))),
  );
  handleIpc(
    IPC.WORKSHOP_APPLY_NPC,
    guarded(
      withRefusalCode(async (input) =>
        (await service()).apply(input, {
          assertRuntimeSafety: runtimeGuard.assertRuntimeSafety,
        }),
      ),
    ),
  );
  handleIpc(
    IPC.WORKSHOP_REMOVE_NPC,
    guarded(
      withRefusalCode(async (input) =>
        (await service()).remove(input, {
          assertRuntimeSafety: runtimeGuard.assertRuntimeSafety,
          probe: targetSizes,
        }),
      ),
    ),
  );

  /* «Своя модель» (14.12.2026): одна заявка с действием — выбрать файл, поменять рост, отменить, забыть, спросить
     состояние. Файл и готовая модель живут только в памяти главного процесса; окну уходят числа и контур. */
  let ownPromise;
  const ownService = () => {
    if (!ownPromise)
      ownPromise = installOptions().then(({ stateDir }) => {
        const service = createOwnModelService({
          run: ownRun,
          readFrame: (id, gameRoot) => frame({ id, gameRoot }, stateDir),
          pickFile: async () => {
            if (!dialog) return null;
            const answer = await dialog.showOpenDialog({
              properties: ["openFile"],
              filters: [{ name: "GLB", extensions: ["glb"] }],
            });
            return answer.canceled || !answer.filePaths?.[0]
              ? null
              : answer.filePaths[0];
          },
        });
        onHibernate("npc-own-model", { sleep: () => service.dispose() });
        return service;
      });
    return ownPromise;
  };
  handleIpc(IPC.NPC_OWN, (event, input) =>
    trusted(event, async () => {
      if (!npcAllowed() || !npcOwnAllowed()) return DENIED;
      const value = safeInput(input) || {};
      const service = await ownService();
      switch (String(value.action)) {
        case "choose":
          return service.choose(value);
        case "height":
          return service.height(value);
        case "cancel":
          return service.cancel();
        case "clear":
          return service.clear(value);
        case "state":
          return service.state(value);
        default:
          return { ok: false, code: "NPC_OWN_ERROR" };
      }
    }),
  );
}
