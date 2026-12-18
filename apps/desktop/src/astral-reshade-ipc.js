/*
 * Каналы «Astral ReShade» (15.12.2026, только альфа): что стоит, подключить,
 * отключить, прочитать и записать общий файл настроек панели. Каналы работают
 * только там, где открыта вкладка (`astral-reshade-flag.js`): на beta и
 * release они отвечают отказом, как у `npc-ipc.js`.
 *
 * «Подключить» и «Отключить» — это `applyReshade` (`reshade-installer.js`) с
 * проектом, собранным ЗДЕСЬ из записи установки: окно проект не шлёт, чужие
 * правки пресета и DLSS 5 не теряются. Подключение кладёт рядом с ReShade
 * дополнение и шрифты (`astral-reshade-pack.js`) и данные пресетов
 * `astral-presets.json` (собираются при установке из кода приложения),
 * оставляет шейдеры и пустой `ReShadePreset.ini` (пресеты включает
 * дополнение) и заводит файл настроек. Карточный пресет прежней вкладки
 * переезжает в «Картинку» настроек, если там пресета ещё нет, — и только после
 * того, как запись в настройки проверена: нечитаемый файл настроек или сбой
 * записи оставляют пресет в проекте. Отключение снимает дополнение; ReShade
 * остаётся, если стоит пресет или DLSS 5, иначе уходит и он. «Вернуть всё как было» (прежнего
 * `ReShade` без пресета) отдельно не помнится — это решение, о нём сказано в
 * отчёте. Вместе с данными пресетов подключение кладёт указатель штатных
 * текстур игры человека `astral-live-index.json` (строит рабочий пул,
 * `astral-live-index-tool.js`); «что стоит» говорит «нужно обновить» и тогда,
 * когда архивы игры стали другими, чем при его построении.
 *
 * Работы мастерской (круг C9): после подключения и «Обновить» рядом с дополнением лежат наборы `astral-live/<набор>/`
 * (`astral-live-works.js`, словари работ — рабочий пул); `READ` отдаёт итог (`liveWorks`) для строки вкладки, «Отключить»
 * убирает наборы вместе с дополнением.
 *
 * Установщик и вспомогательные модули грузятся по требованию (`import()`):
 * статический граф этого модуля — только файл настроек и пакет, а не весь
 * граф `reshade-ipc.js` (`tests/lazy-channel-graphs.test.js`). Регистрация
 * берёт всё параметрами — так её проверяет тест без Electron.
 */

/*
 * Выключатель (`astral-reshade-flag.js`, 15.12.2026, слово владельца): вкладка «Astral ReShade» вместо «ReShade / DLSS 5», каналы
 * приложения и панель в игре — только на канале `alpha`; в beta и release прежняя вкладка, вне известного канала — выключено.
 * Решение принимается один раз при создании окна (`main.js`, `astralReshadeArguments`): от него зависят мост окна (`preload.cjs` по
 * аргументу `--astral-reshade-panel=1`) и эти каналы (`astralReshadeAllowed`). `ASTRAL_RESHADE_PANEL=on|off` решает сразу (проверки
 * и разработка); в собранном приложении слово среды не читается. Сам модуль выключателя лежит в старте главного процесса, поэтому
 * без комментариев (потолок `tests/main-startup-imports.test.js`).
 */
import { createHash } from "node:crypto";
import {
  RESHADE_ASTRAL_PRESETS_FILE,
  astralPresetsJson,
} from "@modovik/optimizer/astral-reshade-data.js";
import {
  RESHADE_PRESET_IDS,
  RESHADE_STYLE_IDS,
  RESHADE_TARGET_IDS,
} from "@modovik/optimizer/reshade.js";
import { astralReshadeAllowed } from "./astral-reshade-flag.js";
import { liveIndexStale } from "./astral-live-index-state.js";
import {
  astralPackFiles,
  astralPackStatus,
  readAstralPackManifest,
} from "./astral-reshade-pack.js";
import {
  astralSettingsFile,
  readAstralSettingsFile,
  writeAstralSettingsFile,
} from "./astral-reshade-settings.js";

const DENIED = Object.freeze({
  ok: false,
  error: { code: "CHANNEL_DENIED", retryAfterSec: 0 },
});

const GAME_PROCESSES = ["GTA5.exe", "PlayGTAV.exe"];

/* Что уже стоит, а в поставке и в коде приложения другое: отпечатки в записи установки против описи и против данных пресетов. */
const outdated = (installed, pack) => {
  const presets = createHash("sha256")
    .update(astralPresetsJson(), "utf8")
    .digest("hex");
  return Object.values(installed.astral).some(
    (place) =>
      place[RESHADE_ASTRAL_PRESETS_FILE] !== presets ||
      Boolean(pack?.files.some((file) => place[file.name] !== file.sha256)),
  );
};

/* Указатель штатных текстур устарел хотя бы в одном месте: архивы игры не те, по которым он построен (или его нет, а игра есть). */
const liveIndexOutdated = async (installed, gameRoot) => {
  for (const id of Object.keys(installed.astral))
    if (await liveIndexStale(installed.liveIndex?.[id] ?? null, gameRoot))
      return true;
  return false;
};

export function registerAstralReshadeIpc({
  IPC,
  handleIpc,
  trusted,
  safeInput,
  installOptions,
  allowed = astralReshadeAllowed,
  /* Подмена для проверок: установщик, список процессов игры, поиск игры RAGE MP, загрузчики ASI, окружение, лог. */
  installer = () => import("./reshade-installer.js"),
  /* Что стоит по записи установки — в модуле Astral-части установки (круг C11), не в установщике. */
  install = () => import("./astral-reshade-install.js"),
  processes = () => import("./game-processes.js"),
  findRage = async () =>
    (await import("./launcher-game-paths.js")).rageGamePath(),
  loaders = () => import("./loaders-on-demand.js"),
  /* Наборы работ мастерской (круг C9): грузятся по требованию, как и установщик. */
  liveWorks = () => import("./astral-live-works.js"),
  /* Черновики сохранённых работ (круг C10) и хост нативного движка для их сборки — тоже по требованию. */
  drafts = () => import("./astral-live-drafts.js"),
  nativeContext = () => ({}),
  tools = {},
  log,
}) {
  const env = () => tools.env || process.env;
  const guarded = (handler) => (event, input) =>
    trusted(event, async () => {
      if (!allowed()) return DENIED;
      return handler(safeInput(input));
    });

  /* Корень игры: из окна, иначе — из RAGE MP (как у прежней вкладки). */
  const withGameRoot = async (input) => {
    if (input?.gameRoot) return input;
    const gameRoot = await findRage().catch(() => null);
    return gameRoot ? { ...input, gameRoot } : input;
  };

  const gameRunning = async () => {
    const run =
      tools.runningProcesses || (await processes()).runningProcessNames;
    return (await run(GAME_PROCESSES).catch(() => [])).length > 0;
  };

  handleIpc(
    IPC.ASTRAL_RESHADE_READ,
    guarded(async (input) => {
      const storage = await installOptions();
      const reshade = await installer();
      const installed = await (
        await install()
      ).readReshadeInstalled(storage.stateDir);
      const pack = await readAstralPackManifest(env());
      /* Корень игры нужен только для меток указателя: нет Astral в записи — его не ищем. */
      const gameRoot = Object.keys(installed.astral).length
        ? (await withGameRoot(input)).gameRoot || ""
        : "";
      const connected = Object.keys(installed.astral).length > 0;
      /* Сколько работ мастерской лежит наборами рядом с дополнением; нет Astral в записи — `null`. */
      const works = connected
        ? await (
            await liveWorks()
          )
            .readLiveWorksFor(storage.stateDir, reshade)
            .catch(() => null)
        : null;
      return {
        files: await astralPackStatus(env()),
        /* Указатель есть, а итога наборов в местах нет (подключено до круга C9) — «Обновить» его заведёт. */
        stale:
          outdated(installed, pack) ||
          (await liveIndexOutdated(installed, gameRoot)) ||
          (works === null &&
            Object.values(installed.liveIndex ?? {}).some(Boolean)),
        gameRunning: await gameRunning(),
        liveWorks: works,
      };
    }),
  );

  handleIpc(
    IPC.ASTRAL_RESHADE_APPLY,
    guarded(async (input) => {
      const storage = await installOptions();
      const value = await withGameRoot(input);
      const reshade = await installer();
      const { project: current } = await (
        await install()
      ).readReshadeInstalled(storage.stateDir);
      const file = astralSettingsFile(env());
      /*
       * Пресет «Картинки» выбирает дополнение: карточный пресет прежней вкладки (`RESHADE_PRESET_IDS`) из проекта уходит,
       * стиль мира на весь экран остаётся. Но сначала его выбор должен оказаться в настройках — иначе после «Подключить»
       * картинка молча пропадёт. Порядок: прочитать файл настроек; нечитаемый (`broken`, `newer`, `busy`) — карточный
       * пресет остаётся в проекте и в ini, как раньше, переезда нет; читаемый — если `picture.preset` ещё `null`, выбор
       * записывается (сила — 100, проценты) и запись проверяется (статус `ok`, пресет и `enabled` на месте); не вышло —
       * пресет остаётся в проекте. Чужой выбор в настройках не затирается. Игра запущена — установка всё равно откажет,
       * настройки не трогаются.
       */
      const carried = RESHADE_PRESET_IDS.includes(current?.preset)
        ? current.preset
        : null;
      let moved = false;
      let drop = carried === null;
      if (carried && !(await gameRunning())) {
        const known = await readAstralSettingsFile(file, { log }).catch(
          () => null,
        );
        if (known?.status === "ok" || known?.status === "missing") {
          if (known.settings.picture.preset !== null) drop = true;
          else {
            const wrote = await writeAstralSettingsFile(
              file,
              { picture: { enabled: true, preset: carried, strength: 100 } },
              { language: value.language, log },
            ).catch(() => null);
            moved =
              wrote?.status === "ok" &&
              wrote.settings.picture.enabled === true &&
              wrote.settings.picture.preset === carried;
            drop = moved;
          }
        }
      }
      const project = {
        ...current,
        preset:
          RESHADE_STYLE_IDS.includes(current?.preset) || (carried && !drop)
            ? current.preset
            : "",
        reshade: true,
        astral: true,
      };
      const result = await reshade.applyReshade(
        { gameRoot: value.gameRoot, project },
        storage.stateDir,
        {
          ...tools,
          astralFiles: tools.astralFiles || astralPackFiles,
          /* Указатель штатных текстур по файлам игры: рабочий пул, сбой установку не роняет. */
          astralLiveIndex:
            tools.astralLiveIndex ||
            (async (request) =>
              (
                await import("./astral-live-index-tool.js")
              ).createLiveIndexTool()(request)),
          /* Нет ASI-прокси в корне игры — Astral ставит свою пару загрузчиков (`loaders-on-demand.js`). */
          ensureGameLoader:
            tools.ensureGameLoader ||
            (async (gameRoot) =>
              (await loaders()).ensureLoadersAtRoot({
                gameRoot,
                stateDir: storage.stateDir,
              })),
        },
      );
      /* Файл настроек заводится при подключении (язык окна); сам по себе он на подключение не влияет, поэтому сбой не отменяет его. */
      if (
        !moved &&
        (result?.targets || []).some((item) => item.action === "installed")
      )
        await writeAstralSettingsFile(
          file,
          {},
          { language: value.language, log },
        ).catch(() => null);
      /* Работы мастерской — наборами рядом с дополнением (по свежему указателю); сбой набора установку не роняет. */
      if (result?.status === "done") {
        const works = await (
          await liveWorks()
        )
          .refreshLiveWorks({
            stateDir: storage.stateDir,
            gameRoot: value.gameRoot,
            env: env(),
            tools,
            reshade,
          })
          .catch(() => null);
        if (works) return { ...result, liveWorks: works };
      }
      return result;
    }),
  );

  handleIpc(
    IPC.ASTRAL_RESHADE_REMOVE,
    guarded(async (input) => {
      const storage = await installOptions();
      const value = await withGameRoot(input);
      const reshade = await installer();
      const installed = await (
        await install()
      ).readReshadeInstalled(storage.stateDir);
      if (!installed.project || !Object.keys(installed.astral).length)
        return { status: "absent", targets: [], warning: "" };
      const project = {
        ...installed.project,
        astral: false,
        reshade: Boolean(
          installed.project.preset || installed.project.dlss.enabled,
        ),
      };
      /* Места с Astral — до снятия: после него записи уже нет, а наборы работ лежат рядом с дополнением. */
      const places = await (
        await liveWorks()
      )
        .livePlaces(storage.stateDir, reshade)
        .catch(() => []);
      const result = await reshade.applyReshade(
        { gameRoot: value.gameRoot, project },
        storage.stateDir,
        tools,
      );
      await (await liveWorks()).removeLiveWorks(places).catch(() => []);
      /* Черновики хранятся рядом с приложением, а не с дополнением: без Astral ReShade диск они не занимают. */
      await (await drafts()).wipeDrafts(storage.stateDir).catch(() => null);
      /* ReShade снят вместе с дополнением — если пара загрузчиков больше никому не нужна, она уходит (только наша). */
      if (value.gameRoot)
        await (
          await loaders()
        )
          .retireLoadersAtRoot({
            gameRoot: value.gameRoot,
            stateDir: storage.stateDir,
          })
          .catch(() => null);
      return result;
    }),
  );

  /*
   * Черновик сохранённой работы (круг C10): окно просит собрать работу из «Моих работ» без записи в игру (`keep`),
   * убрать (`drop`) или переименовать (`rename`). Тихо: ничего не делается, пока Astral ReShade не подключён или
   * запущена игра — диск и процессор зря не тратятся. Сохранённое сразу попадает в наборы (`refreshLiveWorks`).
   */
  handleIpc(
    IPC.ASTRAL_RESHADE_DRAFT,
    guarded(async (input) => {
      const op = String(input?.op);
      if (!["keep", "drop", "rename"].includes(op))
        return { status: "skipped", reason: "bad-op" };
      const storage = await installOptions();
      const reshade = await installer();
      const places = await (
        await liveWorks()
      )
        .livePlaces(storage.stateDir, reshade)
        .catch(() => []);
      if (!places.length) return { status: "skipped", reason: "not-connected" };
      const module = await drafts();
      const stateDir = storage.stateDir;
      let answer;
      let value = input;
      if (op === "drop")
        answer = {
          status: (await module.dropDraft({ stateDir, workId: input.workId }))
            ? "dropped"
            : "absent",
        };
      else if (op === "rename")
        answer = {
          status: (await module.renameDraft({
            stateDir,
            workId: input.workId,
            name: input.name,
          }))
            ? "renamed"
            : "absent",
        };
      else {
        if (await gameRunning())
          return { status: "skipped", reason: "game-running" };
        /* Игра, по которой построен указатель, — её архивы и читает сборка работы; окно папку не шлёт (выбор папки руками тут не к месту). */
        const record = await reshade.readRecord(stateDir).catch(() => null);
        value = {
          gameRoot:
            input.gameRoot ||
            RESHADE_TARGET_IDS.map(
              (id) => record?.targets?.[id]?.liveIndex?.gameRoot,
            ).find(Boolean) ||
            (await withGameRoot({})).gameRoot ||
            "",
        };
        answer = await module.keepDraft({
          stateDir,
          work: input.work,
          gameRoot: value.gameRoot,
          context: nativeContext(),
          tools: tools.drafts,
        });
      }
      if (["kept", "dropped", "renamed"].includes(answer.status)) {
        const works = await (
          await liveWorks()
        )
          .refreshLiveWorks({
            stateDir,
            gameRoot: value.gameRoot || "",
            env: env(),
            tools,
            reshade,
          })
          .catch(() => null);
        if (works) return { ...answer, liveWorks: works };
      }
      return answer;
    }),
  );

  handleIpc(
    IPC.ASTRAL_RESHADE_SETTINGS_READ,
    guarded(async () =>
      readAstralSettingsFile(astralSettingsFile(env()), { log }),
    ),
  );

  handleIpc(
    IPC.ASTRAL_RESHADE_SETTINGS_WRITE,
    guarded(async (input) =>
      writeAstralSettingsFile(astralSettingsFile(env()), input?.patch, {
        language: input?.language,
        log,
      }),
    ),
  );
}
