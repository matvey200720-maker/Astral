/*
 * Снятое проверкой файлов игры — в оболочке (задача 2 ТЗ 10.10.2026).
 *
 * Движок, увидев, что Astral ушёл из архива игры (проверка целостности в
 * Steam, Epic или Rockstar Games Launcher, обновление игры, лаунчер проекта со
 * своей копией), сам переносит свои моды в «снятые» и говорит об этом в
 * профиле (`profile.parked[targetId]`) и событием `restored-by-launcher`.
 * Здесь:
 *   • список снятых модов движка держится для библиотеки, а их записи
 *     мастерской перестают считаться стоящими в игре (`parked-installs.js`);
 *   • по событию — сверка точек работ хоста (`getLibraryStatus`):
 *     откреплённые тоже уходят в снятые;
 *   • «Установить снова» — одна операция главного процесса
 *     (`reinstallAfterRestore`), после неё записи работ получают новые точки.
 *     Целиком («Вернуть» на плашке, «Вернуть моды» в настройках) или по одной
 *     строке библиотеки («Переустановить»): `reinstall({ only })`. Путь один и
 *     описан в `features/library/reinstall-plan.js`.
 * Проекты, «Мои работы» и настройки работ при этом не трогаются.
 */

import { useCallback, useRef, useState } from "react";
import { getLibraryStatus, reinstallAfterRestore } from "../api.js";
import { tr } from "../locales/ui.js";
import { runBesideWorkshopInstalls } from "../features/workshop/install-queue/index.js";
import {
  readParkedInstalls,
  syncParkedMods,
  parkPoints,
  syncParkedPoints,
  unparkPoints,
} from "../features/library/parked-installs.js";
import { isWaiting } from "../features/library/waiting-mods.js";
import {
  forgetReinstallGone,
  markReinstallGone,
  reinstallOutcome,
  reinstallSteps,
} from "../features/library/reinstall-plan.js";
import { reinstallSummary, reinstallWords } from "../features/library/reinstall-copy.js";
import { applyLibraryRemovalResult, readParkedWorkshopUnits, readWorkshopInstallUnits } from "../workshop-library.js";
import { humanFailure } from "../utils/installFailure.js";

const nativeRequest = (unit) => ({
  restorePointId: unit.restorePointId || "",
  patch: unit.patch || "",
  key: unit.key || "",
  name: unit.name || "",
  installedAt: unit.installedAt || "",
});

/** В запрос главного процесса время установки не уходит: оно нужно только окну для порядка. */
const wireStep = ({ installedAt: _at, ...step }) => step;

/**
 * Архив игры вернулся к штатному («Игра вернула оригинальный update.rpf»): ничего из Astral в нём нет, и работы хоста
 * стоять в игре не могут, даже если окно их ещё не сняло — строки Библиотеки при этом на месте (скрин владельца
 * 16.12.2026). Такие точки уходят в «снятые», и возврат их ставит. Точка, что по свежему ответу стоит в игре, остаётся.
 * Отвечает точками, которые ушли в «снятые» именно здесь: что не встало, возвращается к прежнему виду (строка на месте).
 */
function parkRevertedPoints(status, units) {
  const applied = new Set((status?.native?.items || []).filter((item) => item?.state === "applied").map((item) => item.id));
  const already = readParkedInstalls().points;
  const fresh = units.filter((unit) => unit.kind === "native" && unit.restorePointId && !applied.has(unit.restorePointId) && !already.has(unit.restorePointId)).map((unit) => unit.restorePointId);
  parkPoints(fresh);
  return fresh;
}

export function useCheckRemoved({ gameId, language, notify, refreshProfile, catalogRef: given = null }) {
  /* Каталог окна (`nameOf`, `has`, `install`) кладёт сюда оболочка (`features/library/useLibraryReinstall.js`). */
  const ownCatalog = useRef(null);
  const catalogRef = given || ownCatalog;
  const [removed, setRemoved] = useState([]);
  const [revision, setRevision] = useState(0);
  const latest = useRef(null);
  latest.current = { gameId, language, notify, refreshProfile, catalogRef };
  /* Снятые моды движка последнего профиля — без ожидания перерисовки: порядок возврата читает их сразу после `refreshProfile`. */
  const parkedNow = useRef([]);

  /* Профиль пришёл: снятые моды движка и, если проверка файлов только что
     была, — точки работ хоста. */
  const onProfile = useCallback(async (profile, targetId) => {
    const list = Array.isArray(profile?.parked?.[targetId]) ? profile.parked[targetId] : [];
    parkedNow.current = list;
    setRemoved(list);
    let changed = syncParkedMods(list.map((item) => item.modId));
    const events = profile?.reconcile?.[targetId] || [];
    if (list.length || events.some((event) => event?.kind === "restored-by-launcher")) {
      const status = await getLibraryStatus({ targetId }).catch(() => null);
      changed = syncParkedPoints(status) || changed;
    }
    if (changed) setRevision((value) => value + 1);
  }, []);

  /* Пересверить точки работ хоста (библиотека и мастерская открылись): ушедшие — в «снятые», вернувшиеся в игру — обратно. */
  const onLibraryStatus = useCallback((status) => {
    if (syncParkedPoints(status)) setRevision((value) => value + 1);
  }, []);

  /* Что из названных вещей сейчас числится снятым: моды — по профилю движка, работы хоста — по точкам. */
  const needsReturn = (units) => {
    const parked = readParkedInstalls();
    return units.some((unit) =>
      unit.kind === "mod" ? parked.modIds.has(unit.modId) : unit.kind === "native" && parked.points.has(unit.restorePointId),
    );
  };

  /*
   * Вернуть в игру снятое проверкой файлов.
   *
   * Без `only` — всё («Вернуть» на плашке, «Вернуть моды» в настройках). С `only` — единицы одной строки
   * библиотеки («Переустановить»): `[{ kind, modId | restorePointId + patch, name, installedAt }]`.
   * `prepare` — подготовка игры на вернувшемся архиве: у «Вернуть» целиком зовётся всегда, у строки — когда ответ об архиве
   * «вернулся к штатному». Статус снимается до неё (после подготовки архив уже снова «наш», а работ в нём всё равно нет).
   * Порядок — по времени установки (`reinstallSteps`), итог — по каждой вещи (`reinstallOutcome`).
   */
  const reinstall = useCallback(async (options) => {
    const { gameId: targetId, language: lang, notify: show, refreshProfile: refresh, catalogRef: catalog } = latest.current;
    const only = Array.isArray(options?.only) ? options.only : null;
    const prepare = typeof options?.prepare === "function" ? options.prepare : null;
    const words = reinstallWords(lang);
    /* Точки, снятые здесь по ответу «архив штатный»: не вставшие уходят из «снятых» назад — строка не пропадает и не висит в «Вернуть моды» без шанса. */
    let forced = [];
    try {
      if (only) {
        /* Строка: свежий ответ об архиве решает, что именно снято, — окно могло ещё не узнать (`syncParkedPoints`). */
        let status = await getLibraryStatus({ targetId }).catch(() => null);
        syncParkedPoints(status);
        const reverted = status?.status === "reverted";
        if (reverted && prepare) {
          await prepare();
          await refresh?.();
          status = await getLibraryStatus({ targetId }).catch(() => null);
          syncParkedPoints(status);
        }
        if (reverted) forced = parkRevertedPoints(status, only);
        if (forced.length) setRevision((value) => value + 1);
        if (!needsReturn(only)) {
          const named = only.find((unit) => unit.name)?.name || "";
          /* «Уже в игре» — только когда архив признан нашим; иначе Astral честно говорит, что не видит, что слетело. */
          show?.(reverted || (status && status.status !== "intact") ? words.unsure : words.already(only.filter((unit) => unit.name).length > 1 ? "" : named));
          setRevision((value) => value + 1);
          return { mods: { restored: [], lost: [] }, natives: { remap: {}, failed: [] }, outcome: { restored: [], failed: [], skipped: [{ key: "", name: named }] } };
        }
      }
      if (!only) {
        /* «Вернуть» целиком: то же, что у строки, — статус до подготовки решает, какие работы хоста в игре стоять не могут. */
        const status = await getLibraryStatus({ targetId }).catch(() => null);
        syncParkedPoints(status);
        const reverted = status?.status === "reverted";
        if (prepare) await prepare();
        if (reverted) forced = parkRevertedPoints(status, readWorkshopInstallUnits());
        if (forced.length) setRevision((value) => value + 1);
      }
      let steps = [];
      /* Имена модов по `modId`: у работ мастерской (в записи есть `origin`) и у карточек каталога (без него) — вторых при пропаже слоёв подхватит каталог. */
      let names = new Map();
      let works = new Map();
      /* Возврат пишет в тот же update.rpf, что и очередь мастерской: он встаёт за её идущей записью (иначе замок
         главного процесса отвечал «Мастерская уже применяет изменения»), и работы хоста читаются уже после ожидания —
         пока он ждал, очередь могла поставить часть из них сама. */
      const result = await runBesideWorkshopInstalls("library-reinstall", tr("Библиотека"), () => {
        const parked = readParkedInstalls();
        const parkedUnits = readParkedWorkshopUnits();
        const named = [...(only || []), ...parkedUnits].filter((unit) => unit.kind === "mod" && unit.name);
        names = new Map(named.map((unit) => [unit.modId, unit.name]));
        works = new Map(named.filter((unit) => unit.origin).map((unit) => [unit.modId, unit.name]));
        const natives = (only
          ? only.filter((unit) => unit.kind === "native" && parked.points.has(unit.restorePointId))
          : parkedUnits.filter((unit) => unit.kind === "native")
        ).map(nativeRequest);
        const timeOf = new Map(parkedNow.current.map((item) => [item.modId, item.installedAt || ""]));
        const engine = (only
          ? only.filter((unit) => unit.kind === "mod" && unit.modId).map((unit) => ({ modId: unit.modId, installedAt: unit.installedAt || timeOf.get(unit.modId) || "" }))
          : parkedNow.current.filter((item) => !isWaiting(item)).map((item) => ({ modId: item.modId, installedAt: item.installedAt || "" }))
        );
        steps = reinstallSteps({ engine, natives, all: !only });
        /* Прежний вид запроса, пока порядок прост (все снятые моды, потом работы): главному процессу этого довольно. */
        const plain = !only && steps.length === natives.length + 1 && steps[0].kind === "mods" && steps[0].modIds === null;
        return reinstallAfterRestore(
          plain
            ? { targetId, natives: natives.map(wireStep) }
            : { targetId, steps: steps.map(wireStep) },
        );
      });
      applyLibraryRemovalResult(globalThis.localStorage, { remap: result?.natives?.remap || {} });
      unparkPoints(Object.keys(result?.natives?.remap || {}));
      unparkPoints(forced.filter((point) => !(point in (result?.natives?.remap || {}))));
      await refresh?.();
      setRevision((value) => value + 1);
      const outcome = reinstallOutcome(result, { steps, modName: (modId) => names.get(modId) || catalog?.current?.nameOf?.(modId) || "", workNames: works });
      /* Встало — значит, файлы есть; нет файлов — кнопка у строки перестаёт обещать (`rowReinstall`). */
      forgetReinstallGone([...outcome.restored.map((item) => (item.kind === "mod" ? `mod:${item.key}` : `native:${item.key}`))]);
      /* Моду каталога, чьих слоёв нет в хранилище, поможет каталог: он скачает пакет заново. */
      const retrying = [];
      const failed = [];
      for (const item of outcome.failed) {
        if (item.kind === "mod" && item.reason === "lost" && !item.work && catalog?.current?.has?.(item.key)) retrying.push(item);
        else failed.push(item);
      }
      markReinstallGone(failed.filter((item) => item.reason !== "failed").map((item) => (item.kind === "mod" ? `mod:${item.key}` : item.unitKey)));
      /* Список установленного в окне обновился после `refreshProfile`, но перерисовка могла не дойти: каталог смотрит на него, и мод, чьих слоёв нет, он ещё посчитал бы стоящим. */
      if (retrying.length) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        for (const item of retrying) catalog.current.install(item.key);
      }
      const summary = reinstallSummary({ ...outcome, failed }, lang, { retrying: retrying.map((item) => item.name || item.key) });
      show?.(summary.text, summary.tone === "error" ? "error" : undefined);
      return { ...result, outcome };
    } catch (error) {
      if (forced.length) {
        unparkPoints(forced);
        setRevision((value) => value + 1);
      }
      show?.(humanFailure(error, lang), "error");
      return null;
    }
  }, []);

  return { removed, revision, onProfile, onLibraryStatus, reinstall, catalogRef };
}
