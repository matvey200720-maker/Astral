/*
 * Записи установок мастерской изменились не там, где их ждёт открытый редактор (09.12.2026).
 *
 * Редактор держит свою запись (`useInstallRecord`) и слушает только то, что пишет сама очередь применения. Записи, которые кладёт или стирает «Библиотека» (удаление строки,
 * восстановление по следам в игре, `restore-records.js`), хранилище меняют напрямую — и у открытого редактора «Снять из игры» и «Применить» оставались такими, какими были
 * при открытии: арена стояла в игре, а «Как в игре → Применить» была серой. Событие окна говорит: прочитай запись заново.
 */

export const INSTALL_RECORDS_CHANGED_EVENT = "astral:install-records-changed";

/** Сказать открытым редакторам, что записи в хранилище поменялись. Вне окна (тесты ядра) — ничего. */
export function announceInstallRecordsChanged() {
  try {
    if (
      typeof window === "undefined" ||
      typeof window.dispatchEvent !== "function"
    )
      return;
    window.dispatchEvent(new Event(INSTALL_RECORDS_CHANGED_EVENT));
  } catch {
    /* окно без событий — редактор прочтёт записи при следующем открытии */
  }
}

/*
 * Установленные моды поменялись без участия оболочки (14.12.2026): работа мастерской встала на место мода каталога и сняла его
 * (`supersede.js`). Оболочка слушает это событие и читает профиль установок заново — иначе «Загрузки» показали бы снятый мод.
 */
export const INSTALLED_MODS_CHANGED_EVENT = "astral:installed-mods-changed";

/** Сказать оболочке, что список установленных модов поменялся. Вне окна (тесты ядра) — ничего. */
export function announceInstalledModsChanged() {
  try {
    if (
      typeof window === "undefined" ||
      typeof window.dispatchEvent !== "function"
    )
      return;
    window.dispatchEvent(new Event(INSTALLED_MODS_CHANGED_EVENT));
  } catch {
    /* окно без событий — список обновится при следующей сверке профиля */
  }
}
