/*
 * Своя картинка места (слово владельца 10.12.2026, альфа 154, п. 5 — эталон «Лого»): у места одна своя картинка, новая
 * заменяет прежнюю, корзинка убирает свою. Запись в `project.assets`, на которую после правки больше ничего не ссылается,
 * уходит из проекта; файл стирается при сохранении (`deleteUnreferencedWorkshopAssets`), если его не держит другая работа.
 * Ссылка — id записи в настройках модулей (поле места: `playerMarkerAssetId` и т. п.).
 */

const textOf = (modules) => JSON.stringify(modules ?? {});

/**
 * Записи после правки настроек: уходят те, на которые ссылались прежние настройки (`before`) и не ссылаются новые
 * (`after`). Записи, на которые и раньше никто не ссылался (только что загруженная, файлы проекта), остаются.
 */
export function assetsAfterEdit(assets, before, after) {
  const was = textOf(before);
  const now = textOf(after);
  return assets.filter(
    (asset) => !was.includes(asset.id) || now.includes(asset.id),
  );
}

/** Ссылается ли что-то в настройках на запись `id`. */
export function assetReferenced(modules, id) {
  return Boolean(id) && textOf(modules).includes(id);
}

/** Новая настройка модулей после правки места: `update(asset)` — новая настройка модуля `moduleId` или ничего. */
function modulesAfter(project, moduleId, update, asset) {
  const config = typeof update === "function" ? update(asset) : null;
  return config ? { ...project.modules, [moduleId]: config } : null;
}

/** Проект после загрузки: запись добавлена, прежняя своя картинка места (больше никому не нужная) ушла. */
export function projectWithAsset(project, moduleId, asset, update) {
  const modules = modulesAfter(project, moduleId, update, asset);
  return {
    ...project,
    assets: assetsAfterEdit(
      [...project.assets, asset],
      project.modules,
      modules ?? project.modules,
    ),
    ...(modules ? { modules } : {}),
  };
}

/**
 * Проект после корзинки: поле места сброшено и запись ушла одной правкой. Запись, на которую ещё ссылается другое место,
 * остаётся (`kept`); без `update` запись просто уходит.
 */
export function projectWithoutAsset(project, moduleId, asset, update) {
  const modules = modulesAfter(project, moduleId, update, asset);
  const kept = Boolean(modules) && assetReferenced(modules, asset.id);
  return {
    kept,
    project: {
      ...project,
      ...(modules ? { modules } : {}),
      assets: kept
        ? project.assets
        : project.assets.filter((item) => item.id !== asset.id),
    },
  };
}
