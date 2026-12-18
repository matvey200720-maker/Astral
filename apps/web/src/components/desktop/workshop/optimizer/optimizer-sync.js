/*
 * Карточка оптимизации в игру и из игры — очередью мастерской.
 *
 * Кнопки «Применить» у раздела нет (03.10.2026): включил карточку — её
 * состав встаёт в очередь установки и уходит в игру, выключил — снимается.
 * Одно нажатие — одна работа очереди (одна строка на экране «В процессе»)
 * со своими шагами: настройки игры, затем каждый слой. У карточки две
 * половины, и снимаются они по-разному:
 *
 *   переключатели — один общий профиль (`visualsettings.dat`,
 *     `procedural.meta` — одним патчем `update.rpf` с точкой отката, ключи
 *     `settings.xml` — с запомненными прежними значениями). Патч у профиля
 *     один на все карточки: две карточки правят один и тот же файл, и
 *     отдельные патчи на один файл при откате одного из них вернули бы в
 *     игру чужие числа. Поэтому смена профиля сначала снимает стоящий путём
 *     «Библиотеки», а потом ставит новый целиком;
 *   слои из модов — все включённые слои всех карточек одним пакетом
 *     движка (набор, задача 8): переключение карточки — одна пересборка
 *     update.rpf, выключение слоя — тот же набор без него, а не снятие
 *     корзиной (перемотка архива и повтор работ мастерской сверху).
 *
 * Работа берёт цель, сохранённую при нажатии (`saved`): какие переключатели
 * (`tweaks`) и слои (`layers`) карточки должны стоять — только то, что
 * меняется, часть → стоять ли ей. Профиль в момент записи собирается из
 * стоящего и этих правок: работы разных карточек не держат чужих чисел и не
 * спорят, чья цель новее. Повтор не пишет в игру то, что там уже есть.
 *
 * Нажатие меняет желаемое (10.12.2026, владелец: «включил мусор на асфальте,
 * а другие не могу трогать, пока скачается»). Пока идёт работа карточки,
 * следующие нажатия копятся в одной ждущей: она догонит желаемое за идущей.
 * Включил и выключил часть, пока ждала, — ждущая теряет её, а пустая уходит
 * из очереди: лишней установки нет. Пишет в игру по-прежнему одна работа за
 * раз.
 *
 * Отказ (игра запущена, файл занят) приходит словами очереди
 * (`utils/installFailure.js`). Неудачное переключение не снимает того, что
 * стояло: запущенную игру ловит проверка до снятия прежнего профиля, а отказ
 * записи нового возвращает прежний.
 */

import { expandOptimizationLayers, optimizationLayerTitle } from "@modovik/optimizer/layer-ids.js";
import { createOptimizerProfile } from "@modovik/optimizer";
import { optimizationCardParts } from "@modovik/optimizer/cards.js";
import {
  applyOptimizerProfile,
  planLibraryRemoval,
  removeFromLibrary,
  rollbackOptimizerProfile,
} from "../../../../api.js";
import { applyLibraryRemovalResult } from "../../../../workshop-library.js";
import {
  dismissWorkshopInstall,
  enqueueWorkshopInstall,
  workSignature,
} from "../../../../features/workshop/install-queue/index.js";
/* Очередь как она есть в момент нажатия, а не на прошлой отрисовке: два
   щелчка в одном кадре иначе считали бы цель от одной и той же картины. */
import { workshopInstallsStructure } from "../../../../features/workshop/install-queue/queue.js";
import { locateLegacyTarget } from "../../../../features/workshop/install-queue/game-root.js";
import { clearPartFailures, notePartFailures } from "./optimizer-part-status.js";
import {
  installOptimizationSet,
  installedOptimizationLayers,
} from "../../../../features/workshop/install-queue/tasks/optimization-set.js";
import {
  clearAppliedOptimizer,
  readAppliedOptimizer,
  sameSelection,
  writeAppliedOptimizer,
} from "./optimizer-storage.js";
import { tr } from "../../../../locales/ui.js";

/** Ключ работы карточки в очереди. */
export const optimizationCardJobKey = (cardId) =>
  `astral.optimization.card.${cardId}.v1`;

const CARD_JOB_PREFIX = "astral.optimization.card.";

const EMPTY = Object.freeze({ enabled: [] });

const isLive = (job) => job.status === "queued" || job.status === "running";

/* Живые работы раздела в порядке очереди: последняя — то, чем она кончится. */
const sectionJobs = (snapshot) =>
  (snapshot?.jobs || []).filter(
    (job) => isLive(job) && String(job.key).startsWith(CARD_JOB_PREFIX),
  );

/** Профиль, к которому придёт очередь: стоящий плюс правки живых работ раздела по порядку. */
export function profileTarget(snapshot, applied) {
  return sectionJobs(snapshot).reduce(
    (profile, job) => withTweaks(profile, job.saved?.tweaks || {}),
    createOptimizerProfile(applied?.profile || EMPTY),
  );
}

/* Профиль с правками переключателей: `tweaks` — id → стоять ли. */
function withTweaks(profile, tweaks) {
  const enabled = new Set((profile || EMPTY).enabled);
  for (const [id, on] of Object.entries(tweaks)) {
    if (on) enabled.add(id);
    else enabled.delete(id);
  }
  return createOptimizerProfile({ enabled: [...enabled] });
}

/** Стоит ли слой — или будет стоять, когда очередь дойдёт до его работы. */
export function layerTarget(snapshot, layerId) {
  const job = sectionJobs(snapshot)
    .filter((item) => typeof item.saved?.layers?.[layerId] === "boolean")
    .at(-1);
  if (job) return job.saved.layers[layerId];
  return installedOptimizationLayers().has(layerId);
}

/*
 * Снять стоящий профиль тем же путём, что «Библиотека»: хост сам откатывает
 * только верхнюю точку стопки, а поверх профиля к этому времени часто лежат
 * другие работы — «Библиотека» перематывает архив к точке до профиля и
 * ставит их обратно (записи получают новые имена точек). Ключи настроек
 * возвращаются запомненными значениями.
 *
 * Перемотать удаётся не всегда. Слои карточек ставит движок и пересобирает
 * архив поверх точки профиля, а уборка кэша потом забирает её копию; точки
 * нет и у профиля, который встал «уже стоящим». 04.10.2026 «Улицы» так
 * «выключились»: «Библиотека» забыла точку, правки остались в файлах, а
 * карточка показывала «Выключено». Теперь план «Библиотеки» спрашивается
 * заранее, а снятый профиль всегда уходит в `revert` у
 * `applyOptimizerProfile` — вернуть штатными значениями то, что осталось:
 * всё, если перемотки не было (`required`), и только застрявшее ниже
 * потерянной точки, если она была.
 */
async function takeOffProfile(applied, gameRoot) {
  let rewound = false;
  if (applied.restorePointId) {
    const request = {
      gameRoot,
      natives: [{ restorePointId: applied.restorePointId, patch: "" }],
      mods: [],
    };
    const plan = await planLibraryRemoval(request).catch(() => null);
    const action = plan?.natives?.[0]?.action;
    /* Перемотка сквозь слои движка — пересборка всех модов каталога, по
       десять с лишним минут на каждое переключение карточки. Точка под
       движком уже погребена, её копию всё равно заберёт уборка: дешевле и
       так же верно вернуть правки штатными значениями поверх. «forget» —
       точка уже вне цепочки: «Библиотека» только забудет её. */
    const rewind = action === "remove" && !plan?.engineReplay;
    if (plan?.status === "ready" && (rewind || action === "forget")) {
      const result = await removeFromLibrary(request);
      applyLibraryRemovalResult(globalThis.localStorage, result);
      rewound = result?.natives?.[0]?.action === "remove";
    }
  }
  if (Object.keys(applied.settingsPrevious || {}).length)
    await rollbackOptimizerProfile({
      gameRoot,
      restorePointId: "",
      previous: applied.settingsPrevious,
    });
  return applied.profile?.enabled?.length
    ? { profile: applied.profile, required: !rewound }
    : null;
}

/* «Вернуть россыпь штатной»: человек сам выбрал после отказа «россыпь
   чужая» (бета 15.10) — главный процесс возвращает её штатной. */
const scatterChoice = (forceScatter) => (forceScatter ? { forceScatter: true } : {});

/* Поставить профиль и запомнить, чем его снимать. */
async function installProfile(profile, gameRoot, locale, revert = null, forceScatter = false) {
  const result = await applyOptimizerProfile({
    profile,
    gameRoot,
    locale,
    ...(revert ? { revert: revert.profile, revertRequired: revert.required } : {}),
    ...scatterChoice(forceScatter),
  });
  writeAppliedOptimizer({
    profile,
    appliedAt: new Date().toISOString(),
    /* Имя точки отката: без него выключение вернуло бы только настройки. */
    restorePointId: String(result?.restorePointId || result?.id || ""),
    files: (result?.files || []).map((file) => file.file || file),
    /* Прежние значения ключей `settings.xml` — их вернёт выключение. */
    settingsPrevious: result?.settings?.previous || {},
  });
  return result;
}

/**
 * Профиль в игру: стоящий снимается, цель ставится целиком. Цель, которая
 * уже стоит, ничего не пишет. `forceScatter` — повтор после отказа
 * «россыпь чужая» с выбором человека «Вернуть россыпь штатной».
 */
export async function syncOptimizerProfile(target, { locale = "ru", forceScatter = false } = {}) {
  const next = createOptimizerProfile(target);
  const applied = readAppliedOptimizer();
  if (sameSelection(next, applied?.profile || EMPTY)) return { unchanged: true };
  const game = await locateLegacyTarget();
  /* Игра запущена — отказ до снятия прежнего, а не после. */
  await applyOptimizerProfile({ gameRoot: game.path, checkOnly: true });
  const revert = applied ? await takeOffProfile(applied, game.path) : null;
  if (!next.enabled.length) {
    if (revert)
      try {
        await applyOptimizerProfile({
          gameRoot: game.path,
          profile: EMPTY,
          revert: revert.profile,
          revertRequired: revert.required,
          locale,
          ...scatterChoice(forceScatter),
        });
      } catch (error) {
        /* Без перемотки правки остались в файлах — карточка не врёт
           «Выключено»: запись остаётся, без точки (её уже нет) и без
           настроек (они вернулись). После перемотки профиля в игре нет. */
        if (revert.required)
          writeAppliedOptimizer({ ...applied, restorePointId: "", settingsPrevious: {} });
        else clearAppliedOptimizer();
        throw error;
      }
    clearAppliedOptimizer();
    return { removed: true };
  }
  clearAppliedOptimizer();
  try {
    const result = await installProfile(next, game.path, locale, revert, forceScatter);
    return { installed: true, skipped: result?.skipped?.length || 0 };
  } catch (error) {
    /* Новый не встал — прежний возвращается на место. */
    if (applied?.profile?.enabled?.length)
      await installProfile(applied.profile, game.path, locale).catch(() => {});
    throw error;
  }
}

/**
 * Слои в игру и из игры — набором (задача 8): к тому, что стоит сейчас,
 * применяются изменения работы (`layers` — слой → должен ли стоять), и весь
 * набор ставится одной установкой.
 */
export async function syncOptimizationLayers(layers) {
  const target = installedOptimizationLayers();
  /* Прежнее имя цельного слоя в работе — это все его части. */
  for (const [layerId, on] of Object.entries(layers))
    for (const part of expandOptimizationLayers([layerId])) {
      if (on) target.add(part);
      else target.delete(part);
    }
  return installOptimizationSet({ layers: [...target] });
}

/* Шаги работы карточки — те части, что меняются. */
function cardSteps(saved, locale) {
  return [
    {
      id: "prepare",
      label: tr("Подготовка"),
      hint: tr("Astral проверяет, что игра закрыта, и сверяет то, что уже стоит"),
    },
    ...(Object.keys(saved.layers).length
      ? [
          {
            id: "layers",
            label: Object.keys(saved.layers)
              .map((layerId) => optimizationLayerTitle(layerId, locale))
              .join(", "),
            hint: tr("Все включённые слои — одним набором: одна пересборка update.rpf на переключение, без перемотки работ мастерской"),
          },
        ]
      : []),
    ...(Object.keys(saved.tweaks).length
      ? [
          {
            id: "profile",
            label: tr("Настройки игры"),
            hint: tr("visualsettings.dat, procedural.meta и settings.xml: прежняя настройка снимается, новая ставится одним патчем с точкой отката"),
          },
        ]
      : []),
  ];
}

/*
 * Работа карточки: слои — одним набором, затем настройки игры. Набор идёт
 * первым: профиль — патч поверх архива, и пересборка набора после него
 * сначала перебазировала бы архив (минута на каждое переключение).
 */
async function runCardJob(saved, { report, locale }) {
  report({ step: "prepare" });
  if (Object.keys(saved.layers).length) {
    report({ step: "layers" });
    await syncOptimizationLayers(saved.layers);
  }
  if (Object.keys(saved.tweaks).length) {
    report({ step: "profile" });
    await syncOptimizerProfile(
      withTweaks(readAppliedOptimizer()?.profile, saved.tweaks),
      { locale, forceScatter: saved.forceScatter === true },
    );
  }
  return {};
}

/** Работы карточки в очереди: идущая (её цель уже в деле) и ждущая (в неё копятся нажатия). */
export function cardJobs(snapshot, cardId) {
  const key = optimizationCardJobKey(cardId);
  const own = (snapshot?.jobs || []).filter((job) => job.key === key);
  return {
    running: own.find((job) => job.status === "running") || null,
    queued: own.find((job) => job.status === "queued") || null,
  };
}

/** Стоит ли часть — или будет стоять, когда очередь дойдёт до её работы. */
export function partTarget(snapshot, applied, part) {
  return part.kind === "tweak"
    ? profileTarget(snapshot, applied).enabled.includes(part.id)
    : layerTarget(snapshot, part.id);
}

/* Части, которые меняет нажатие: у части — она сама; у всей карточки —
   основной состав (включение) или всё вместе с отдельными (выключение). */
const pressedParts = (card, on, parts) =>
  parts || optimizationCardParts(card).filter((part) => !on || !part.optional);

/* Стоит ли часть в игре сейчас, без очереди: так работа и узнаёт, что
   из её цели не встало. */
function partInGame(part) {
  return part.kind === "tweak"
    ? (readAppliedOptimizer()?.profile?.enabled || []).includes(part.id)
    : installedOptimizationLayers().has(part.id);
}

const partsOfSaved = (saved) => [
  ...Object.entries(saved.tweaks).map(([id, on]) => ({ kind: "tweak", id, on })),
  ...Object.entries(saved.layers).map(([id, on]) => ({ kind: "layer", id, on })),
];

/**
 * Переключить карточку или часть её состава. Нажатие меняет желаемое: части,
 * которые меняются, ложатся в ждущую работу карточки (одна на карточку,
 * за идущей). Часть, которая вернулась к тому, к чему и так придёт очередь,
 * из ждущей уходит; пустая ждущая снимается.
 *
 * `changed` — части, чьё желаемое поменялось (шаг истории); `done` — итог
 * работы, `null`, если ставить нечего.
 *
 * @param {{
 *   card: { id: string, tweaks: string[], layers: string[], optional: string[] },
 *   on: boolean,
 *   parts?: Array<{ kind: "tweak"|"layer", id: string }>,
 *   snapshot?: object,
 *   applied: object|null,
 *   title: string,
 *   editor: string,
 *   locale?: string,
 * }} input `parts` — только эти части (переключатель части в составе
 *   карточки); без него — основной состав, а при выключении и отдельные.
 * @returns {{ changed: object[], done: Promise<{ ok: boolean, message?: string, cancelled?: boolean }>|null }}
 */
export function toggleOptimizationParts({
  card,
  on,
  parts = null,
  snapshot = workshopInstallsStructure(),
  applied,
  title,
  editor,
  locale = "ru",
}) {
  const pressed = pressedParts(card, on, parts);
  const changed = pressed.filter(
    (part) => partTarget(snapshot, applied, part) !== on,
  );
  /* Новое нажатие — новая просьба: прежний отказ этих частей уже не про них. */
  clearPartFailures(pressed);
  const { queued } = cardJobs(snapshot, card.id);
  /* К чему придёт очередь без ждущей работы карточки — от этого и считается, что ей ещё ставить. */
  const before = {
    jobs: (snapshot?.jobs || []).filter((job) => job !== queued),
  };
  const wanted = {
    tweaks: { ...queued?.saved?.tweaks },
    layers: { ...queued?.saved?.layers },
  };
  for (const part of changed)
    wanted[part.kind === "tweak" ? "tweaks" : "layers"][part.id] = on;
  const tweaks = Object.fromEntries(
    Object.entries(wanted.tweaks).filter(
      ([id, value]) =>
        partTarget(before, applied, { kind: "tweak", id }) !== value,
    ),
  );
  const layers = Object.fromEntries(
    Object.entries(wanted.layers).filter(
      ([id, value]) => layerTarget(before, id) !== value,
    ),
  );
  const saved = {
    on: [...Object.values(tweaks), ...Object.values(layers)].some(Boolean),
    tweaks,
    layers,
  };
  const affected = partsOfSaved(saved);
  if (!affected.length) {
    /* Включил и выключил, пока ждала: ставить нечего — ждущая уходит. */
    if (queued) dismissWorkshopInstall(queued.id, "queued");
    return { changed, done: null };
  }
  if (!changed.length) return { changed, done: null };

  const done = new Promise((resolve) => {
    enqueueWorkshopInstall({
      key: optimizationCardJobKey(card.id),
      signature: workSignature(saved),
      title,
      editor,
      steps: cardSteps(saved, locale),
      operation: saved.on ? "install" : "remove",
      saved,
      run: ({ report, saved: job }) => runCardJob(job, { report, locale }),
      onDone: () => {
        clearPartFailures(affected);
        resolve({ ok: true });
      },
      onFailed: (message) => {
        /* Отказ — у тех частей, что так и не встали как просили. */
        notePartFailures(
          affected.filter((part) => partInGame(part) !== part.on),
          message,
        );
        resolve({ ok: false, message });
      },
      /* Ждущую работу убрали из очереди — итога не будет. */
      onCancelled: () => resolve({ ok: false, cancelled: true }),
    });
  });
  return { changed, done };
}
