/*
 * «Установить снова» после проверки файлов игры (задача 2 ТЗ 10.10.2026) и
 * «Переустановить» у строки библиотеки (16.12.2026).
 *
 * Проверка целостности в Steam, Epic или Rockstar Games Launcher (или
 * обновление игры, или лаунчер проекта со своей копией) кладёт в игру
 * штатный update.rpf — и Astral снимает свои моды из «установленного»: моды
 * каталога и работы-слои движка — в «снятые» (`parked-mods.js` движка),
 * работы, поставленные нативным хостом (мини-карта, прицел, небо…), окно
 * откладывает своими записями. Проекты и «Мои работы» не трогаются.
 *
 * Здесь всё это возвращается одной операцией по списку шагов `steps`, в том
 * порядке, в каком окно их назвало:
 *   • шаг `mods` — движок кладёт снятые слои поверх нынешней игры одной
 *     транзакцией (`restoreParkedMods`): все снятые (`modIds: null`) или
 *     только названные;
 *   • шаг `native` — работа хоста ставится заново из своей папки патча: та
 *     же дорога, что у корзины библиотеки, когда она ставит обратно работы,
 *     лежавшие сверху (`library-removal.js`), — с запиской пересборки, если
 *     она есть (патч соберётся поверх нынешнего архива).
 *
 * Порядок шагов — порядок установки (окно сортирует по времени): мод,
 * поставленный позже работы, встаёт после неё и остаётся сверху, как был
 * («новый мод старше»). Без `steps` — прежний порядок: сначала все снятые
 * моды, потом работы по списку `natives`.
 *
 * Что не встало, называется в ответе с причиной: `patch-missing` (папки
 * патча нет — кэш почистили), `install-failed` (хост отказал), у модов —
 * `lost` (слоёв нет в хранилище) и `skipped` (мод не снят: он и так в игре
 * или о нём движок не знает). Работа без файлов честно называется:
 * её ставит заново только её редактор.
 */

import path from "node:path";
import { liveArchivePath } from "./native-restore-chain.js";

const MAX_NATIVES = 64;
const MAX_STEPS = 160;
const MAX_MOD_IDS = 512;
const text = (value, limit = 1024) => (typeof value === "string" ? value.trim().slice(0, limit) : "");
const errorText = (error) => String(error?.message || error || "Неизвестная ошибка");

const nativeOf = (item) => ({
  restorePointId: text(item?.restorePointId, 80),
  patch: text(item?.patch),
  key: text(item?.key, 200),
  name: text(item?.name, 200),
});

/* Работа без папки патча в запросе остаётся: её нечем поставить, и ответ называет её `patch-missing`, а не молчит. */
const nameable = (item) => Boolean(item.patch || item.restorePointId || item.key);

const modIdsOf = (value) =>
  Array.isArray(value) ? [...new Set(value.map((id) => text(id, 200)).filter(Boolean))].slice(0, MAX_MOD_IDS) : null;

/**
 * Запрос окна. `natives` — работы хоста по порядку установки (прежний вид);
 * `modIds` — какие снятые моды вернуть (`null`/нет — все); `steps` — готовый
 * порядок: `{ kind: "mods", modIds }` и `{ kind: "native", … }`.
 */
export function reinstallRequest(value) {
  const natives = (Array.isArray(value?.natives) ? value.natives : [])
    .slice(0, MAX_NATIVES)
    .map(nativeOf)
    .filter(nameable);
  const request = { natives };
  const modIds = modIdsOf(value?.modIds);
  if (modIds) request.modIds = modIds;
  if (Array.isArray(value?.steps)) {
    const steps = [];
    for (const step of value.steps.slice(0, MAX_STEPS)) {
      if (step?.kind === "mods") steps.push({ kind: "mods", modIds: modIdsOf(step.modIds) });
      else if (step?.kind === "native") {
        const item = nativeOf(step);
        if (nameable(item)) steps.push({ kind: "native", ...item });
      }
    }
    request.steps = steps;
  }
  return request;
}

/** Шаги по запросу: названные окном или прежний порядок «сначала моды, потом работы». */
function stepsOf({ steps, natives = [], modIds = null }) {
  if (Array.isArray(steps)) return steps;
  return [{ kind: "mods", modIds }, ...natives.map((item) => ({ kind: "native", ...item }))];
}

/**
 * `tools`: `restoreEngine({ modIds })` → ответ `restoreParkedMods`;
 * `resolvePatch(patch)` → папка патча или пустая строка; `validatePatch`,
 * `recomposePatch`, `installPatch({ patch, gameRoot })` → `{ id }` новой
 * точки; `assertRuntimeSafety`; `fingerprint(file)`; `report(status)`.
 */
export async function reinstallAfterRestore({ gameRoot, natives = [], modIds = null, steps = null }, tools) {
  const result = {
    mods: { restored: [], lost: [] },
    natives: { remap: {}, failed: [] },
  };
  /* Фаза только вперёд: «Возврат модов» после «Работ мастерской» откатил бы полосу назад. */
  const phases = new Set();
  const report = (phase) => {
    if (phases.has(phase) && phase !== "complete") return;
    phases.add(phase);
    tools.report?.({ phase, cancellable: false });
  };
  report("prepare");
  await tools.assertRuntimeSafety?.(gameRoot);
  for (const step of stepsOf({ steps, natives, modIds })) {
    if (step.kind === "mods") {
      /* Названы одни имена, и ни одного нет — движку делать нечего. */
      if (Array.isArray(step.modIds) && !step.modIds.length) continue;
      report(phases.has("reinstall-works") ? "reinstall-works" : "restore-mods");
      const engine = await tools.restoreEngine({ modIds: Array.isArray(step.modIds) ? step.modIds : null });
      const restored = [...(engine?.restored || [])];
      const lost = [...(engine?.lost || [])];
      result.mods.restored.push(...restored);
      result.mods.lost.push(...lost);
      /* Названный мод, которого среди снятых нет: он и так в игре или движок о нём не знает. Поле есть, только когда такие нашлись. */
      const skipped = Array.isArray(step.modIds) ? step.modIds.filter((id) => !restored.includes(id) && !lost.includes(id)) : [];
      if (skipped.length) result.mods.skipped = [...(result.mods.skipped || []), ...skipped];
      continue;
    }
    report("reinstall-works");
    const item = nativeOf(step);
    const directory = await tools.resolvePatch(item.patch);
    if (!directory) {
      result.natives.failed.push({ ...item, reason: "patch-missing", message: "Файлов работы больше нет в кэше Astral — откройте её редактор и нажмите «Применить»." });
      continue;
    }
    try {
      await tools.assertRuntimeSafety?.(gameRoot);
      const fresh = tools.recomposePatch ? await tools.recomposePatch(directory).catch(() => null) : null;
      const patch = fresh?.patch || directory;
      if (!fresh) await tools.validatePatch?.(patch);
      const installed = await tools.installPatch({ patch, gameRoot });
      const id = String(installed?.id || "");
      if (!id) throw new Error("Нативный хост не вернул точку отката.");
      result.natives.remap[item.restorePointId || item.key || patch] = { restorePointId: id, patch };
    } catch (error) {
      result.natives.failed.push({ ...item, reason: "install-failed", message: errorText(error) });
    }
  }
  const live = await tools.fingerprint?.(liveArchivePath(path.resolve(gameRoot))).catch(() => null);
  result.archive = live ? { sha256: live.sha256, size: live.size } : null;
  report("complete");
  return result;
}
