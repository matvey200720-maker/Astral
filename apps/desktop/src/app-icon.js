/*
 * Значок приложения для `main.js`: на старте только эта прослойка. Сам модуль (`app-icon-core.js`: выбор, окна и ярлыки) и
 * контракт значка грузятся при первом обращении — старт главного процесса держит потолок исходников
 * (`main-startup-imports.test.js`). `applyToWindow` и `restoreLater` ошибок наружу не отдают: значок окно не роняет.
 */
export function lazyAppIcon(options) {
  let made = null;
  const load = () => (made ??= import("./app-icon-core.js").then((module) => module.appIconOf(options)));
  const safely = (work, what) =>
    load()
      .then(work)
      .catch((error) => options.log("warn", `${what}: ${error?.message || error}`));
  const get = () => ({
    get: async () => (await load()).get(),
    set: async (value) => (await load()).set(value),
  });
  get.applyToWindow = (win) => safely((icon) => icon.applyToWindow(win), "значок окна не поставлен");
  /** Через `delay`: установщик и обновление могли вернуть ярлыкам штатный значок — выбранный возвращается. */
  get.restoreLater = (delay = 20_000) =>
    setTimeout(() => void safely((icon) => icon.restore(), "ярлыки не обновлены"), delay).unref?.();
  return get;
}

/** Мосты окна: прочитать выбор и поставить новый. Выбор — просьба интерфейса, вид значения проверяет контракт. */
export function registerAppIconIpc({ IPC, handleIpc, trusted, appIcon }) {
  handleIpc(IPC.APP_ICON_GET, (event) => trusted(event, () => appIcon().get()));
  handleIpc(IPC.APP_ICON_SET, (event, value) => trusted(event, () => appIcon().set(value)));
}
