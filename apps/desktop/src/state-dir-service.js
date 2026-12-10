/*
 * Служба мастерской, привязанная к каталогу состояния хранилища (журнал игрока 04.12.2026).
 *
 * Службы наборов (перекраска, дороги, остановки, флаги, звуки, подсадки…) создавались один раз за запуск и запоминали `stateDir`
 * первого вызова. Человек перенёс хранилище с C: на D: («Настройки → Хранилище») — погода уже писала в новую папку, а дороги,
 * остановки и флаги до перезапуска Astral собирали пакеты в прежнюю `%LOCALAPPDATA%\Astral\cache\backups`, мерили место на C:
 * («ASTRAL_INSUFFICIENT_SPACE drive=C: need=4032507397 free=252768256») и не находили своих файлов (ENOENT: их унёс перенос).
 *
 * Здесь служба живёт, пока каталог состояния тот же: каждый вызов спрашивает `installOptions()` (он и так дёшев — его зовут на
 * каждый кадр предпросмотра), сменился `stateDir` — служба создаётся заново под новый каталог. Одновременные вызовы делят один
 * Promise; отказ создания не запоминается — следующий вызов пробует снова. Отказ самого `installOptions()` остаётся отказом:
 * хранилище не готово — установка обязана падать.
 */
export function serviceForStateDir(installOptions, create) {
  let current = null;
  return async function service() {
    const options = await installOptions();
    const stateDir = options?.stateDir;
    if (current && current.stateDir === stateDir) return current.promise;
    const entry = {
      stateDir,
      promise: Promise.resolve().then(() => create(options)),
    };
    current = entry;
    entry.promise.catch(() => {
      if (current === entry) current = null;
    });
    return entry.promise;
  };
}
