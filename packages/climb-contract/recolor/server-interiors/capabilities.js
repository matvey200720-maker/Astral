/*
 * «Интерьеры серверов»: что установка умеет ставить для проекта — договор окна (28.11.2026, int-install).
 *
 * Окно не показывает орган, чью правку установка не читает: «признак `true`, только если установка сегодня читает это поле работы и ставит его
 * для этого проекта». Здесь — одна таблица на всё окно; её связь с установкой держит тест (`tests/server-interiors-capabilities.test.js`):
 * признак включён ровно тогда, когда поле работы из `SERVER_INTERIOR_CAPABILITY_FIELDS` читает `apps/desktop/src/server-interiors/install.js`
 * (список `SERVER_INTERIORS_READS`), и сборка с этим полем меняет пакет.
 *
 * Признаки (имена те же, что у местной заготовки окна, плюс три наших):
 *   glossOutside — блеск листа здания снаружи (`exterior.sheets[лист].gloss`): материалам частей здания с этим листом (с 28.11, этап 5);
 *   pictureOutside — своя картинка на листе здания снаружи (`exterior.sheets[лист].picture`; байты картинки едут вместе с работой);
 *   fit, fill, finish, hideSheet — подгонка картинки листа (`contain`/`cover`), ровная заливка, узор/картинка/градиент, «убрать лист»;
 *   gloss — блеск (ползунок): установка ставит его шейдером модели; у проекта со сторожем строения его может отбросить сторож (`shineGuard`) — причину
 *     тогда называет отчёт (`summary.unexpressed`);
 *   effects — эффект цвета листа (`sheets[лист].effect`: градиент, радуга, перелив, линия; `normalizeColourEffect`), полоса цветов вдоль развёртки листа (`stripPixels`); старшинство —
 *     после `finish`, до `colour` (`SERVER_INTERIORS_SHEET_ORDER`), запреты арены те же (наложения не красятся);
 *   islands — своя картинка в острова развёртки листа (`sheets[лист].islands`: `[{ rect: [u0, v0, u1, v1], aspect?, flipU?, flipV?, swap? }]`, нужна `picture`; без островов — на весь лист);
 *   parts, itemPicture, itemModel, emblems — органы арены, которых у интерьеров серверов пока нет;
 *   hide, additions — «Спрятать» вещь и слой «добавлено Astral» (правки типов `.ytyp`: у Majestic выключены, включатель — `ytyp`);
 *     оболочку помещения (стены, пол, потолок) установка не прячет никогда: запись работы уходит в `skipped` видом `shellHide` (`server-interiors/shell.js`);
 *   placeModels, placeModelsExperimental — свои объекты интерьера (`place-models.js` главного процесса): ставятся, если политика проекта это разрешает
 *     (`interiorModelsAllowed`: проекты без сторожа — открыто, Majestic — по слову арены в альфе, аварийный выключатель гасит всех); у Majestic — с пометкой
 *     «экспериментально». Ответ зависит от окружения главного процесса, поэтому приходит в ответе сухого плана (`models[проект]`) и подаётся вторым аргументом;
 *   itemOnly — облик одной вещи копией модели (этап 6, `entities[вещь].own = { лист: { colour, gloss } }`): правка типов `.ytyp` (сущность вещи смотрит на копию), поэтому только
 *     там, где правки типов включены, как «Спрятать»; цвет — тоном по светотени листа, блеск — шейдером копии; прочие поля листа вещи пока не ставятся (отчёт: `itemSheetField`);
 *   stockSheets — штатная вещь игры красится листами своей модели (перекрашенные файлы модели игры в контейнере слоя Astral, без копии модели и без
 *     `.ytyp`, решение ведущей 04.12): выключатель главного процесса (`stockSheetsAllowed`, ответ сухого плана `stock`), по умолчанию выключен — в игре
 *     не проверено (решение ведущей 04.12, 02:13). Выключен — штатная вещь как в альфе 132: только своя копия там, где ставятся правки типов. Поля
 *     работы у признака нет (правка — те же `sheets`), поэтому его нет и в таблице полей;
 *   notYet — подпись, почему части органов нет (русский ключ словаря; перевод — `tr` в месте отрисовки).
 *
 * Модуль без зависимостей.
 */

/* Подпись выключенных «Спрятать» и слоя добавок у Majestic. */
export const SERVER_INTERIORS_NOT_YET =
  "На Majestic пока не ставится: не проверено в игре";

/** Проекты реестра (`registry.js`): по ним главный процесс отдаёт свою политику в ответе сухого плана. */
export const SERVER_INTERIOR_PROJECT_IDS = Object.freeze([
  "majestic",
  "gta5rp",
  "novarp",
]);

/* Проекты, чьи модели клиент сверяет по строению (сторож установки): у них правки типов выключены, пока владелец не проверит в игре. */
export const SERVER_INTERIORS_GUARDED_PROJECTS = Object.freeze(["majestic"]);

/*
 * Какое поле работы (`work.js`) стоит за признаком. `null` — поля у работы пока нет (орган ещё не заведён). Эти же пути читает
 * `SERVER_INTERIORS_READS` установки; расхождение ловит тест.
 */
export const SERVER_INTERIOR_CAPABILITY_FIELDS = Object.freeze({
  gloss: "sheets.gloss",
  glossOutside: "exterior.sheets.gloss",
  pictureOutside: "exterior.sheets.picture",
  fit: "sheets.fit",
  fill: "sheets.fill",
  finish: "sheets.finish",
  hideSheet: "sheets.hidden",
  hide: "entities.hidden",
  additions: "additions",
  placeModels: "models",
  placeModelsExperimental: "models",
  itemOnly: "entities.own",
  effects: "sheets.effect",
  islands: "sheets.islands",
  parts: null,
  itemPicture: null,
  itemModel: null,
  emblems: null,
});

/** Орган, которого установка не ставит нигде. Включается строкой ниже, когда установка научится (этап 5 и далее). */
const OFF = false;

/**
 * `project` — проект реестра (`majestic`, `gta5rp`, …). Второй аргумент — ответ главного процесса (сухой план): `ytyp` — включены ли правки типов у Majestic
 * (в собранном приложении всегда `false`: `ytypEditsAllowed`), `models` — разрешает ли политика свои объекты ЭТОМУ проекту (`answer.models[project]`:
 * `interiorModelsAllowed`). Ответа ещё нет (`models` не задан) — политика по умолчанию: объекты открыты у проектов без сторожа, у Majestic выключены.
 * `stock` — включён ли выключатель штатных вещей (`stockSheetsAllowed`); только `true` включает.
 * Возвращает замороженный набор признаков.
 */
export function serverInteriorCapabilities(
  project,
  { ytyp = false, models = null, stock = false } = {},
) {
  const guarded = SERVER_INTERIORS_GUARDED_PROJECTS.includes(project);
  const typesOn = !guarded || ytyp === true;
  const modelsOn =
    models === null || models === undefined ? !guarded : models === true;
  return Object.freeze({
    /* Блеск: установка читает `sheets.gloss` и `entities.gloss` у всех проектов. Сторож строения Majestic блеск не отбросил ни разу на настоящих байтах казино
       (`scripts/server-interiors/probe-gloss-guard.mjs`: 191 из 205 моделей приняты, 14 — шейдер без блеска, 0 отброшено); не лёгший блеск называет отчёт. */
    gloss: true,
    glossOutside: true,
    pictureOutside: true,
    fit: true,
    fill: true,
    finish: true,
    effects: true,
    hideSheet: true,
    islands: true,
    parts: OFF,
    itemPicture: OFF,
    itemModel: OFF,
    emblems: OFF,
    hide: typesOn,
    additions: typesOn,
    placeModels: modelsOn,
    placeModelsExperimental: modelsOn && guarded,
    itemOnly: typesOn,
    stockSheets: stock === true,
    notYet: typesOn ? "" : SERVER_INTERIORS_NOT_YET,
  });
}
