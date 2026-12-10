/*
 * «Интерьеры серверов» — договор набора `serverinteriors` для редактора и очереди «Установить» (27.11.2026, int-install).
 *
 * Корень работы — тот, что описывает `work.js` (`{ version, interiors: { <ключ реестра>: правки } }`), плюс имя работы. Здесь — то, что нужно
 * `useRecolorEditor` и очереди установки: пустая работа, разбор, строка для хранилища, отпечаток очереди, «как в игре» ли, кнопки «Стандарт» и
 * «Сбросить». Сам договор набора в общий `RECOLOR_PROJECTS` не вписан нарочно: раздел виден только в Alpha и dev, и закрытые сборки о нём не знают.
 * Модуль без зависимостей, кроме `work.js`.
 */

import { normalizeServerInteriorsWork } from "./work.js";

export const SERVER_INTERIORS_SET = "serverinteriors";
const NAME_LIMIT = 60;

const plain = (value) =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};

export function createServerInteriorsProject() {
  return normalizeServerInteriorsProject({});
}

/** Приводит работу в порядок; лишнее отбрасывается молча. */
export function normalizeServerInteriorsProject(input) {
  const source = plain(input);
  return {
    ...normalizeServerInteriorsWork(source),
    name: String(source.name ?? "")
      .trim()
      .slice(0, NAME_LIMIT),
  };
}

export function parseServerInteriorsProject(text) {
  try {
    return normalizeServerInteriorsProject(
      typeof text === "string" ? JSON.parse(text) : text,
    );
  } catch {
    return createServerInteriorsProject();
  }
}

export const serializeServerInteriorsProject = (project) =>
  JSON.stringify(normalizeServerInteriorsProject(project));

/** Ни один интерьер не правлен — ставить нечего («Применить» снимает установку). */
export const serverInteriorsProjectIsStock = (input) =>
  Object.keys(normalizeServerInteriorsProject(input).interiors).length === 0;

/** Отпечаток очереди: правки по интерьерам в стабильном порядке (имя работы файлы не меняет). */
export function serverInteriorsProjectSignature(input) {
  const { interiors } = normalizeServerInteriorsProject(input);
  return JSON.stringify(
    Object.keys(interiors)
      .sort()
      .map((key) => [key, interiors[key]]),
  );
}

/** «Стандарт»: правки сняты, имя остаётся. */
export const applyServerInteriorsStandard = (input) => ({
  ...createServerInteriorsProject(),
  name: normalizeServerInteriorsProject(input).name,
});
export const resetServerInteriorsProject = applyServerInteriorsStandard;

/**
 * Имена своих картинок (ключи хранилища окна), по возрастанию: по ним окно собирает байты для установки. Картинка листа, картинка отделки листа
 * (`finish.image.asset`) — внутри и у здания снаружи.
 */
export function serverInteriorsPictures(input) {
  const names = new Set();
  for (const work of Object.values(
    normalizeServerInteriorsProject(input).interiors,
  ))
    for (const sheet of [
      ...Object.values(work.sheets),
      ...Object.values(work.exterior?.sheets || {}),
    ]) {
      if (sheet.picture) names.add(sheet.picture);
      if (sheet.finish?.mode === "image" && sheet.finish.image.asset)
        names.add(sheet.finish.image.asset);
    }
  return [...names].sort();
}

/** Код для друга: картинки живут в хранилище окна владельца и в код не едут — лист у друга станет «как в игре». */
export function shareableServerInteriorsProject(input) {
  const project = normalizeServerInteriorsProject(input);
  const interiors = {};
  for (const [key, work] of Object.entries(project.interiors)) {
    /* Свои картинки живут в хранилище окна владельца: лист у друга без картинки (и без её подгонки `fit`), отделка-картинка — без отделки. */
    const bare = (map) => {
      const out = {};
      for (const [name, sheet] of Object.entries(map || {})) {
        const { picture: _picture, ...rest } = sheet;
        if (rest.finish?.mode === "image") delete rest.finish;
        if (Object.keys(rest).length) out[name] = rest;
      }
      return out;
    };
    /* Свои объекты — сетки и картинки в хранилище окна владельца: в код они не едут (у друга интерьер встанет без них). Объекты из игры — тоже: их предпросмотр
       (сетка и лист) лежит там же, и у друга такой объект стоял бы в игре, не показываясь в окне (28.11.2026, перед альфой). */
    const { models: _models, gameObjects: _gameObjects, ...rest } = work;
    interiors[key] = {
      ...rest,
      sheets: bare(work.sheets),
      exterior: { ...work.exterior, sheets: bare(work.exterior?.sheets) },
    };
  }
  return normalizeServerInteriorsProject({ ...project, interiors });
}

export const serverInteriorsLostInCode = (input) =>
  serverInteriorsPictures(input).length > 0 ||
  Object.values(normalizeServerInteriorsProject(input).interiors).some(
    (work) =>
      (work.models || []).length > 0 || (work.gameObjects || []).length > 0,
  );

/** Договор набора для `useRecolorEditor`. */
export const SERVER_INTERIORS_CONTRACT = Object.freeze({
  set: SERVER_INTERIORS_SET,
  create: createServerInteriorsProject,
  normalize: normalizeServerInteriorsProject,
  parse: parseServerInteriorsProject,
  serialize: serializeServerInteriorsProject,
  signature: serverInteriorsProjectSignature,
  isMod: serverInteriorsProjectIsStock,
  isStock: serverInteriorsProjectIsStock,
  standard: applyServerInteriorsStandard,
  reset: resetServerInteriorsProject,
  shareable: shareableServerInteriorsProject,
  lostInCode: serverInteriorsLostInCode,
});
