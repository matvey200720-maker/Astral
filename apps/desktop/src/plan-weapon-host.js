import { explainDiskFull, isDiskFull } from "./disk-space.js";

/*
 * План установки ганпака без готового хоста оружия (разбор 01.12.2026, `docs/beta/incident-2026-12-01-enospc-gunpack-plan.md`).
 *
 * Установка каталога готовит хост «Astral Weapons DLC» сама, до скачивания (`installer-ipc.js`, шаг «подготовка оружия», с 30.10.2026).
 * А «Установить» в окне сначала просит план, и план без хоста отказывал «Базовый RPF-архив для проверки не найден: …/astral_weapons/dlc.rpf»:
 * человек видел слова про архив, а хост не вставал, пока подготовка при запуске не отработает заново (на полном диске — никогда).
 *
 * Здесь план делает то же, что установка: хоста нет — готовит его и просит план ещё раз. Диск полон — отказ словами про диск
 * (`disk-space.js`: диск, сколько свободно), а не про архив. Хост не вышел по другой причине — прежний отказ плана, причина в журнале.
 */
const WEAPON_HOST_MISSING = /Базовый RPF-архив для проверки не найден:\s*update\/x64\/dlcpacks\/astral_weapons\/dlc\.rpf/i;

export const isWeaponHostMissing = (error) => WEAPON_HOST_MISSING.test(String(error?.message || ""));

/**
 * @param {object} input
 * @param {() => Promise<object>} input.plan план установки (вызывается не больше двух раз)
 * @param {object} input.manifest манифест пакета: хост готовим только пакету с `direct-weapon-dlc-v1`, как установка
 * @param {() => Promise<unknown>} input.provision подготовка хоста оружия
 * @param {() => Promise<void>} [input.assertRuntimeSafety] игра не запущена и не заблокирована (как перед записью установки)
 * @param {Array<string>} [input.roots] папки, чьи тома проверяются на нехватку места (кэш Astral, папка игры)
 * @param {(message: string) => void} [input.note] строка в журнал
 */
export async function planWithWeaponHost({ plan, manifest, provision, assertRuntimeSafety, roots = [], note = () => {}, statfs }) {
  try {
    return await plan();
  } catch (refusal) {
    if (!isWeaponHostMissing(refusal) || !manifest?.capabilities?.includes("direct-weapon-dlc-v1")) throw refusal;
    try {
      await assertRuntimeSafety?.();
      await provision();
    } catch (failure) {
      /* Игра запущена и подобные отказы со своими словами — как есть: они говорят человеку, что сделать. */
      if (failure?.name === "InstallBlockedError") throw failure;
      note(`план установки: хост оружия не подготовлен — ${String(failure?.message || failure).slice(0, 600)}`);
      if (isDiskFull(failure)) throw await explainDiskFull(failure, { roots, ...(statfs ? { statfs } : {}) });
      throw refusal;
    }
    return await plan();
  }
}
