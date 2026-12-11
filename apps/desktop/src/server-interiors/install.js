/*
 * «Интерьеры серверов» (27.11.2026, только Astral Alpha и dev) — установка: правки интерьера Majestic / GTA 5 RP / Nova RP из
 * мастерской пишутся в игру.
 *
 * Что ставится. Работа редактора (`climb-contract/recolor/server-interiors/work.js`) — цвет, блеск, своя картинка на лист, спрятанные вещи
 * и переключатель слоя «добавлено Astral». Сборщик берёт файлы интерьера из папки игрока (пак сервера, каталог «Интерьеров проектов»:
 * `locateUnits`) и кладёт в контейнер слоя Astral `x64/astral/astral_srv_<номер>.rpf` в `update.rpf` ТОЛЬКО ИЗМЕНЁННЫЕ копии собственных
 * файлов сервера под теми же именами (схема Миами и арены Majestic: «новое старше», сервер берёт файл по имени):
 *   • листы (`.ytd`, их HD-копии `+hi`/`+hidr`, листы, встроенные в модели) — цвет по светотени, своя картинка (`bakeFile`);
 *   • модели (`.ydr`) — блеск шейдеров (`shineDrawable`);
 *   • типы (`.ytyp`) — спрятанные вещи (дальность прорисовки 1 см, как у магазинов и арены: комнаты, порталы и номера сущностей на месте)
 *     и вещи слоя «добавлено Astral» (`additions.js`), если слой включён в работе.
 * Карт, коллизий и `_manifest.ymf` в пакете нет: интерьер у сервера уже стоит. Байт чужих паков в поставке Astral нет — копии
 * собираются на ПК игрока.
 *
 * Вещь работы называется номером (`entities`): `<номер>` — по порядку `mloEntities` первого помещения интерьера, `<помещение>:<номер>` —
 * помещение названо именем или хешем (восемь шестнадцатеричных цифр). Номер — тот же, что у кадра интерьера (`scene.js`: свои сущности
 * помещения, затем сущности наборов). Спрятать можно только свою сущность помещения (сущность набора лежит в другом месте типов); цвет и блеск
 * вещи ложатся на лист и модель вещи из файлов сервера — у штатной вещи игры (её модели у сервера нет) правки нет, об этом говорит отчёт.
 * Цвет вещи красит лист её модели везде, где этот лист стоит (лист общий) — отчёт называет такие листы.
 *
 * Что проверяется до сборки (отказ — словами, без пакета): правок нет; интерьера нет в реестре или в папках игрока; файл не читается, это
 * не ресурс игры, больше предела или имя принадлежит самой игре; одно имя с разным содержимым у двух интерьеров; не хватает места в
 * update.rpf. Дальше манифест проходит строгую проверку доверия (`server-interiors-manifest-trust.js`), которую повторяет движок.
 *
 * В живой игре на сервере не проверено: Astral собрал ровно то, что сложил бы оверлей по именам; берёт ли клиент сервера файлы из
 * `update.rpf` поверх своих, видно только в игре. Снятие возвращает `update.rpf` байт в байт (слой движка).
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { keysFromDirectory } from "@modovik/rpf7/node";
import { decodeTextureRef, readDrawable } from "@modovik/rage-drawable";
import { openResourceWith } from "@modovik/ypt/resource-core";
import { shineDrawable } from "@modovik/ypt";
import { inspectProfile } from "@modovik/install-engine";
import { rpf7Room } from "@modovik/install-engine/rpf-limits.js";
import {
  SERVER_INTERIORS_MAX_FILES,
  SERVER_INTERIORS_MAX_FILE_BYTES,
  SERVER_INTERIORS_MAX_TOTAL_BYTES,
  SERVER_INTERIORS_MAX_UNITS,
  buildServerInteriorsManifest,
  isLocalServerInteriorsManifest,
  isServerInteriorFileName,
  isServerInteriorsModId,
  serverInteriorContainer,
} from "@modovik/install-engine/server-interiors-manifest-trust.js";
import { hexBytes } from "@modovik/climb-contract/recolor";
import { SHEET_PLATE_SIDE } from "@modovik/climb-contract/recolor/majestic-sheets";
import {
  SERVER_INTERIORS_SHEET_FILES_LIMIT,
  normalizeServerInteriorsWork,
  normalizeSheetFiles,
  sheetFilesOver,
} from "@modovik/climb-contract/recolor/server-interiors/work";
import { normalizeInteriorModels } from "@modovik/climb-contract/recolor/server-interiors/work-models";
import { normalizeInteriorGameObjects } from "@modovik/climb-contract/recolor/server-interiors/work-game-objects";
import { skipRecord } from "@modovik/climb-contract/recolor/server-interiors/report";
import {
  archiveKeysDirectory,
  provisionArchiveSupport,
} from "../loader-provisioner.js";
import { writePackageFiles } from "../package-files.js";
import { lazyFolderReader } from "../project-interiors/file-source.js";
import { openGameNames } from "../project-interiors/game-names.js";
import { installList, locateUnits } from "../project-interiors/install.js";
import { joaat, mloEntities, mloEntitySlot, readMapTypes } from "../project-interiors/meta.js";
import { unitRoot } from "../project-interiors/store.js";
import { bakeFile, inflateRaw } from "../recolor-sheets.js";
import { stockSheetsAllowed } from "./stock-switch.js";
import { finishSource } from "../finish-bake.js";
import { liftColour } from "../recolor-arenas.js";
import {
  guardActive,
  modelStructure,
  structureDifferences,
} from "../arena-shell-guard.js";
import { HIDDEN_LOD, patchMloEntities } from "../recolor-shops.js";
import { addEntities, loadAdditions, normalizeAddition } from "./additions.js";
import { shellEntityIndexes } from "./shell.js";
import { openStockItems } from "./stock-items.js";
import { addInteriorObjects } from "./game-objects.js";
import { lightChangeOf, restyleDrawableLights } from "./light-patch.js";
import {
  addItemCopies,
  buildItemCopy,
  growTypesWithCopies,
} from "./item-copies.js";
import {
  defaultExteriorScene,
  defaultOpenIndex,
  exteriorPlaceOf,
  planExterior,
  readPackOverrides,
  withoutSharedSheets,
} from "./exterior.js";
import { exteriorPackNames } from "./exterior-places.js";

/* Где лежит работа в игре — для строки в окне. */
export const SERVER_INTERIORS_CONTAINER_LABEL =
  "x64/astral/astral_srv_<номер>.rpf";

const KEEP_PACKAGES = 2;
const MB = 1024 * 1024;
const BAKED = /\.(ytd|ydr|ydd|yft)$/i;
const SHEETS = /\.(ytd|ydr|ydd|yft)$/i;
const MODEL = /\.ydr$/i;
const TYPES = /\.ytyp$/i;

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const baseOf = (file) => file.slice(file.lastIndexOf("/") + 1);
const stemOf = (name) => name.replace(/\.[^.]+$/, "");
const megabytes = (bytes) => Math.max(1, Math.round(bytes / MB));
const fill = (template, ...values) =>
  template.replace(/\{(\d+)\}/g, (_, slot) =>
    String(values[Number(slot)] ?? ""),
  );
const hex8 = (hash) => (hash >>> 0).toString(16).padStart(8, "0");
const isResource = (bytes) =>
  bytes.length >= 16 &&
  [..."RSC7"].every((char, at) => bytes[at] === char.charCodeAt(0));

/* Слова отказов: шаблоны с `{n}` есть в словаре окна (`zone-server-interiors-install-2711.js`), и слой перевода разметки переводит их на экране. */
export const SERVER_INTERIORS_REFUSALS = Object.freeze({
  nothing: "Правок нет — ставить нечего.",
  noGame:
    "Интерьеры серверов ставятся рядом с файлами вашей игры — подключите GTA V.",
  noRegistry:
    "Интерьера «{0}» нет в списке этой версии Astral — обновите Astral.",
  conflict:
    "Записи «{0}» и «{1}» стоят на одном интерьере и правят «{2}» по-разному — оставьте одну правку.",
  ytypOff:
    "На Majestic правки типов интерьера «{0}» (спрятать вещь, слой «добавлено Astral») пока не ставятся: не проверено в игре.",
  noId: "У интерьера «{0}» в списке нет номера в каталоге — поставить его нельзя.",
  noInterior:
    "Интерьера «{0}» нет среди ваших файлов: укажите папку с файлами сервера, где он лежит, и нажмите «Установить» ещё раз.",
  tooMany: "За один раз ставится не больше {0} интерьеров — отметьте поменьше.",
  noFile:
    "Файла «{0}» интерьера «{1}» не нашлось в вашей папке — проверьте источник.",
  notResource:
    "Файл «{0}» интерьера «{1}» не в формате игры — такой файл игра не откроет.",
  tooBigFile: "Файл «{0}» интерьера «{1}» слишком велик: {2} МБ.",
  inGame:
    "Файл «{0}» интерьера «{1}» уже есть в самой игре — правка файла игры не ставится.",
  clash:
    "Файл «{0}» нужен и интерьеру «{1}», и интерьеру «{2}», а правки у них разные — в игре он может быть только один.",
  /* Один лист одного файла игры у двух интерьеров по-разному (обзор 04.12, находка 5): разные листы сводятся в один файл, один лист — нет. */
  stockClash:
    "Лист «{0}» файла игры «{1}» правят и интерьер «{2}», и интерьер «{3}», но по-разному — в игре этот файл один на всех. Оставьте у листа одну правку.",
  tooBigAll:
    "Файлы интерьеров займут {0} МБ — больше предела в {1} МБ за один раз.",
  tooManyFiles:
    "Правки затронут {0} файлов — больше предела в {1} за один раз.",
  archiveFull:
    "В update.rpf игры не хватает места: интерьеры займут {0} МБ, а свободно {1} МБ (сейчас архив {2} МБ, предел — {3} МБ). Снимите другие наборы Astral.",
  nothingChanged:
    "Правки интерьера «{0}» не коснулись ни одного файла: листы и вещи из работы не нашлись ни в файлах пака, ни у штатных вещей игры.",
  badEntity:
    "Вещь «{0}» интерьера «{1}» названа неверно: нужен номер или «помещение:номер».",
  noMlo:
    "Помещения «{0}» нет в интерьере «{1}» — слой «добавлено Astral» собран для другой версии пака.",
  badAddition:
    "Запись слоя «добавлено Astral» интерьера «{0}» не читается — обновите Astral.",
  noLayer:
    "Слоя «добавлено Astral» «{0}» интерьера «{1}» в этой версии Astral нет — обновите Astral или выключите слой.",
  noPicture:
    "Картинка листа «{0}» не пришла — откройте лист в студии текстур и поставьте картинку ещё раз.",
  badPicture:
    "Картинка листа «{0}» не читается или больше 16 МБ: нужны PNG, JPEG или WebP.",
  trust: "Собранные файлы интерьеров не прошли строгую проверку доверия.",
});

/*
 * `files` правки листа штатной вещи — где окно нашло лист в своей сцене, а не сама правка: у двух записей одного интерьера одна правка с разными
 * файлами — не противоречие, файлы складываются (обзор 04.12, находка 7).
 */
const withoutFiles = (key, value) => (key === "files" ? undefined : value);
function joinFiles(a, b) {
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a))
    return a;
  const out = { ...a };
  for (const [key, value] of Object.entries(b)) {
    if (key === "files")
      out.files = normalizeSheetFiles([...(a.files || []), ...(value || [])]);
    else if (key in a) out[key] = joinFiles(a[key], value);
  }
  return out;
}

/*
 * Листы, у которых договор работы обрезал `files` до предела (`normalizeSheetFiles`): лист в отброшенных файлах остаётся как в игре — отчёт называет
 * это строкой `sheetFilesCut`, а не молчит (обзор 04.12, находка 6). `keys` — записи реестра задания (сведённые — все).
 */
function cutSheetFiles(input, keys) {
  const cut = new Map();
  const visit = (sheets) => {
    for (const [name, edit] of Object.entries(sheets || {})) {
      const over = sheetFilesOver(edit?.files);
      if (over > 0) {
        const sheet = String(name).toLowerCase();
        cut.set(sheet, Math.max(cut.get(sheet) || 0, over));
      }
    }
  };
  for (const key of keys) {
    const raw = input?.interiors?.[key];
    if (!raw || typeof raw !== "object") continue;
    visit(raw.sheets);
    visit(raw.exterior?.sheets);
    for (const entity of Object.values(raw.entities || {})) visit(entity?.own);
  }
  return [...cut];
}

/* Свести правки второй записи в первое задание того же интерьера; одно и то же — не противоречие. */
function mergeJobs(into, other) {
  const same = (a, b) =>
    JSON.stringify(a, withoutFiles) === JSON.stringify(b, withoutFiles);
  const fold = (target, source, label) => {
    for (const [name, edit] of Object.entries(source || {})) {
      if (target[name] !== undefined && !same(target[name], edit))
        throw refuse("conflict", into.label, other.label, label + name);
      target[name] =
        target[name] === undefined ? edit : joinFiles(target[name], edit);
    }
  };
  const work = {
    ...into.work,
    entities: { ...into.work.entities },
    sheets: { ...into.work.sheets },
    exterior: {
      entities: { ...into.work.exterior?.entities },
      sheets: { ...into.work.exterior?.sheets },
    },
  };
  fold(work.entities, other.work.entities, "вещь ");
  fold(work.sheets, other.work.sheets, "лист ");
  fold(work.exterior.entities, other.work.exterior?.entities, "вещь снаружи ");
  fold(work.exterior.sheets, other.work.exterior?.sheets, "лист снаружи ");
  /* Свои объекты (`place-models.js`): списки двух записей — один список интерьера, в пределах его предела. */
  const models = normalizeInteriorModels([
    ...(into.work.models || []),
    ...(other.work.models || []),
  ]);
  if (models.length) work.models = models;
  const gameObjects = normalizeInteriorGameObjects([
    ...(into.work.gameObjects || []),
    ...(other.work.gameObjects || []),
  ]);
  if (gameObjects.length) work.gameObjects = gameObjects;
  /* Свет помещения: у двух записей один интерьер — свет один; разный — противоречие. */
  if (other.work.light) {
    if (work.light && !same(work.light, other.work.light)) throw refuse("conflict", into.label, other.label, "свет");
    work.light = other.work.light;
  }
  into.work = work;
  into.keys = [...(into.keys || [into.key]), other.key];
  /* Слой добавок и здание снаружи — у той записи, у которой они есть. */
  if (other.additions && !into.additions) {
    into.additions = true;
    into.entry = { ...into.entry, additions: other.entry.additions };
  }
  if (!into.entry.exterior?.anchor && other.entry.exterior?.anchor)
    into.entry = {
      ...into.entry,
      project: other.entry.project,
      pack: other.entry.pack,
      exterior: other.entry.exterior,
    };
  into.label = `${into.label} / ${other.label}`;
  into.keys = [...(into.keys || [into.key]), other.key];
}

/*
 * Сторож строения (как у арены Majestic, `arena-shell-guard.js`, опыт 20.11.2026): клиент Majestic падает («Invalid asset» → abort), если модель с именем
 * сервера собрана нашим движком иначе, чем у сервера. Каждая записываемая модель (`.ydr`, `.ydd`, `.yft`) сверяется с исходным файлом сервера или игры: заголовок,
 * геометрии с вершинами и индексами, материалы, листы (имя, размер, формат, мипы). Не равна — не пишется; остаётся перекраска без блеска, а если и она меняет
 * строение, файла нет вовсе (в игре остаётся модель сервера). Всё названо в `summary.unexpressed`.
 * Политика арены Majestic: правки типов сервера (`.ytyp`: спрятать вещь, слой «добавлено Astral») по умолчанию выключены — включатель
 * `ASTRAL_SERVER_INTERIORS_YTYP=1` (как `ASTRAL_ARENA_YTYP=1`; в собранном приложении его нет). У GTA 5 RP модели из игры игрока, сверять нечего, правки типов включены.
 */
export const SERVER_INTERIORS_NOTES = Object.freeze({
  modelGuard:
    "Модель «{0}» интерьера «{1}» не записана: клиент сервера принимает только модели с прежним строением, а эта правка его меняет — остаётся модель сервера.",
  shineGuard:
    "Блеск модели «{0}» интерьера «{1}» не записан: он меняет строение модели, которое клиент сервера не принимает; перекраска листов осталась.",
  ytypOff:
    "На Majestic правки типов интерьера «{0}» (спрятать вещь, слой «добавлено Astral») пока не ставятся: не проверено в игре.",
  additionsShownOnly:
    "Интерьер «{0}»: добавленные Astral вещи показаны только в окне, на сервере их ставит скрипт — в игру Astral их не пишет.",
  overlaySheet:
    "Лист «{0}» интерьера «{1}» не перекрашен: это наложение (наклейка, свет или тень) с прозрачностью, общий цвет и узор на него не ложатся.",
  glowBlack:
    "Лист «{0}» интерьера «{1}» не залит чёрным: это свечение, от чёрного лампа погаснет — лист остался как на сервере.",
  liftedColour:
    "Цвет листа «{0}» интерьера «{1}» поднят до нижнего порога яркости: в игре чёрное на чёрном не видно, оттенок и рисунок листа сохранены.",
  exteriorFar:
    "Здание интерьера «{0}» снаружи перекрашено вблизи, а издалека остаётся штатным: дальние виды здания Astral пока не красит.",
});

/* Выключатель перекраски штатных вещей (проход ниже, «Листы штатных моделей на месте») — `stock-switch.js`. */
export { stockSheetsAllowed };

/** Правки типов (`.ytyp`) для записи реестра: у Majestic — только за включателем, у остальных проектов включены. */
export const ytypEditsAllowed = (project) =>
  !guardActive(project) || process.env.ASTRAL_SERVER_INTERIORS_YTYP === "1";

/*
 * Причины `summary.skipped[]` (`kind`, фразы, `skipRecord`) — договор `climb-contract/recolor/server-interiors/report.js`: окно берёт коды и
 * фразы оттуда же.
 */

/*
 * Поля работы (`climb-contract/recolor/server-interiors/work.js`), которые установка читает сегодня и ставит хотя бы для одного проекта. С этим
 * списком окно сверяет таблицу возможностей (`capabilities.js`: признак включён, только если поле здесь); тест
 * `tests/server-interiors-capabilities.test.js` проверяет и сам список — сборка с полем меняет пакет, без поля из списка — нет.
 */
export const SERVER_INTERIORS_READS = Object.freeze([
  "entities.colour",
  "entities.gloss",
  "entities.hidden",
  "entities.own",
  "sheets.colour",
  "sheets.tone",
  "sheets.gloss",
  "sheets.picture",
  "sheets.fit",
  "sheets.islands",
  "sheets.fill",
  "sheets.finish",
  "sheets.effect",
  "sheets.hidden",
  "additions",
  "models",
  "exterior.entities",
  "exterior.sheets",
  "exterior.sheets.gloss",
  "exterior.sheets.picture",
]);

const GUARDED_MODEL = /\.(ydr|ydd|yft)$/i;

/** Правка листа красит пиксели: цвет, тон, своя картинка, отделка, «убрать лист». */
const paintsPixels = (edit) =>
  edit.colour !== undefined ||
  edit.tone !== undefined ||
  edit.picture !== undefined ||
  Boolean(edit.finish) ||
  Boolean(edit.effect) ||
  edit.hidden === true;

/** Источник отделки для `bakeFile`: узор и градиент — из каталога, своя картинка — из присланных (`pictures`). */
const finishSourcesOf = (pictures) => (settings) =>
  finishSource(settings, new Map(Object.entries(pictures)));

/** Что запреты арены не дали покрасить или подняли — человеку в «не установлено» (`summary.unexpressed`). */
function noteSheets(report, label, notes) {
  for (const [kind, names] of [
    ["overlaySheet", notes.overlay],
    ["glowBlack", notes.glow],
  ])
    for (const name of [...names].sort())
      report.unexpressed.push({ kind, name, interior: label });
  /* Поднятый цвет называется вместе с самим цветом (`colour`, `#rrggbb`): окно покажет его в кадре до установки. */
  const lifted =
    notes.lifted instanceof Map
      ? notes.lifted
      : new Map([...notes.lifted].map((name) => [name, null]));
  for (const [name, colour] of [...lifted].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  ))
    report.unexpressed.push({
      kind: "liftedColour",
      name,
      ...(colour ? { colour } : {}),
      interior: label,
    });
}

/**
 * Сторож строения для одного файла: `base` — исходный (сервера или игры), `current` — что собрано, `replay` — перекраска без блеска. Возвращает
 * `{ current, painted, shined }` для записи или `null` — не писать. Что отброшено — в `unexpressed`.
 */
async function guardModel({
  tools,
  active,
  name,
  base,
  current,
  painted,
  shined,
  lit = 0,
  replay,
  unexpressed,
  label,
}) {
  if (!active || !GUARDED_MODEL.test(name) || current === base)
    return { current, painted, shined, lit };
  const differences = tools.differences(current, base, name);
  if (!differences.length) return { current, painted, shined, lit };
  const plain = shined ? await replay() : null;
  if (plain?.painted && !tools.differences(plain.bytes, base, name).length) {
    unexpressed.push({
      kind: "shineGuard",
      name,
      interior: label,
      differences,
    });
    return { current: plain.bytes, painted: plain.painted, shined: 0, lit };
  }
  unexpressed.push({ kind: "modelGuard", name, interior: label, differences });
  return null;
}

/* Отказ словами; `code` — ключ `SERVER_INTERIORS_REFUSALS`, `args` — вставки: окно переводит шаблон само (сухой план отдаёт их как есть). */
const refuse = (key, ...values) =>
  Object.assign(new Error(fill(SERVER_INTERIORS_REFUSALS[key], ...values)), {
    code: key,
    args: values,
  });

/* ------------------------------------------------------------------ *
 * Листы: цвет, блеск, своя картинка
 * ------------------------------------------------------------------ */

/* Картинка лежит на всём листе, растянутая, и заменяет его пиксели целиком (`sheetOp` «Своей картинки» у Majestic). */
const WHOLE_SHEET = Object.freeze({ rect: Object.freeze([0, 0, 1, 1]) });
const PICTURE_TRANSFORM = Object.freeze({
  fit: "stretch",
  background: "clear",
});
const PICTURE_LIMIT = Object.freeze({ bytes: 16 * 1024 * 1024, side: 4096 });

/* Как своя картинка ложится на лист: «вписать» оставляет поля листом как был (`keep`), «заполнить» обрезает по краю; без `fit` — растянуть, как раньше. */
const PICTURE_FITS = Object.freeze({
  contain: Object.freeze({ fit: "contain", background: "keep" }),
  cover: Object.freeze({ fit: "cover", background: "keep" }),
});
const PICTURE_STRETCH = PICTURE_TRANSFORM;

/**
 * Правка листа для `bakeFile`. Старшинство (`SERVER_INTERIORS_SHEET_ORDER`): `hidden` → прозрачный лист; `picture` (+ `fit`) → своя картинка на лист;
 * `finish` → узор, картинка или градиент отделки; `colour` (+ `fill`) → ровная заливка (плашка или `fill`) либо тон по светотени. Нет ничего из этого —
 * `null` (только блеск). `context.lift` — как у арены Majestic: цвет крупного листа темнее порога яркости поднимается до порога (`liftColour`), оттенок
 * и рисунок листа остаются; `context.lifted` — множество, куда падают имена поднятых листов (для отчёта).
 */
export function sheetOpOf(edit, ref, context = {}) {
  if (!edit) return null;
  if (edit.hidden) return { transparent: true };
  if (edit.picture)
    return {
      image: edit.picture,
      /* Острова из работы (вторая волна) — вместо всего листа; нет островов — картинка на весь лист, как раньше. */
      islands: edit.islands?.length ? edit.islands : [WHOLE_SHEET],
      transform: PICTURE_FITS[edit.fit] || PICTURE_STRETCH,
    };
  if (edit.finish) return { finish: edit.finish };
  /* Эффект цвета — полоса цветов вдоль развёртки листа (`stripPixels`: тон по светотени текселя); цвета листа он заменяет. */
  if (edit.effect) return { strip: edit.effect };
  /* Тон самого листа главнее общего цвета и не бывает заливкой: рисунок листа остаётся. */
  const colour = edit.tone || edit.colour;
  if (!colour) return null;
  const plate = Math.max(ref?.width || 0, ref?.height || 0) <= SHEET_PLATE_SIDE;
  const raised =
    context.lift && !plate ? liftColour(colour) : { colour, lifted: false };
  if (raised.lifted) context.lifted?.add(ref?.name || "", raised.colour);
  /* Тон наложения: прозрачность листа остаётся байт в байт. */
  const keep = edit.tone ? { keepAlpha: true } : null;
  /* «Только эта поверхность»: цвет лишь в её местах листа (`surface-mask.js`). */
  const places = edit.islands?.length ? { islands: edit.islands } : null;
  if (plate || (edit.fill && !edit.tone))
    return { flat: hexBytes(raised.colour), ...keep, ...places };
  return {
    tint: raised.colour,
    /* Опора — средний пиксель листа: у поднятого порогом цвета и у цвета с меткой «светлота от листа» (`light: "sheet"`, 05.12.2026; тон наложения — прежний). */
    ...(raised.lifted || (edit.light === "sheet" && !edit.tone) ? { ref: "mean" } : {}),
    ...keep,
    ...places,
  };
}

/* Лист-свечение по имени (лампы, неон, эмиссия): чёрной заливкой он гаснет. */
const GLOW_SHEET =
  /(?:^|[_\-.])(?:emi|emis|emissive|glow|neon|lamp|lght|light)(?:[_\-.]|$)|emissive/i;
/* Лист-наложение (наклейки, свет, тени): средняя прозрачность ниже порога арены; на него ложится только свой тон (`tone`), не общий цвет и не узор. */
const OVERLAY_ALPHA = 230;
const meanAlphaOf = (ref) => {
  try {
    const { rgba } = decodeTextureRef(ref, { level: 0 });
    let sum = 0;
    for (let at = 3; at < rgba.length; at += 4) sum += rgba[at];
    return sum / Math.max(1, rgba.length / 4);
  } catch {
    return 255;
  }
};

/**
 * Выбор правки листа для `bakeFile` с запретами арены: лист-наложение берёт только свой тон (`tone`, прозрачность не трогается) — общий цвет, отделка и эффект
 * на него не ложатся; на листе без прозрачности `tone` не читается. Лист-свечение не заливается чёрным
 * (`#000000` = «не менял»), цвет крупных листов Majestic не темнее порога (`liftColour`). `hidden` и своя картинка — явное действие человека, запретов нет.
 * `notes` — `{ overlay, glow, lifted }`: множества имён листов для отчёта; `lifted` — `Map` лист → поднятый цвет (`#rrggbb`).
 */
export function guardedSheetPicker(
  edits,
  { lift = false, notes = null, alphaOf = meanAlphaOf } = {},
) {
  const alpha = new Map();
  return (texture, ref) => {
    let edit = edits.get(texture);
    if (!edit || edit.hidden || edit.picture) return sheetOpOf(edit, ref);
    if (edit.finish || edit.effect || edit.tone || edit.colour) {
      if (!alpha.has(texture)) alpha.set(texture, alphaOf(ref));
      if (alpha.get(texture) < OVERLAY_ALPHA) {
        if (!edit.tone) {
          notes?.overlay.add(texture);
          return null;
        }
        edit = { tone: edit.tone };
      } else if (edit.tone) {
        /* Тон — поле наложения: на листе без прозрачности он не читается, там свой `colour`. */
        const { tone: _tone, ...rest } = edit;
        edit = rest;
      }
      if (
        lift &&
        GLOW_SHEET.test(texture) &&
        !edit.finish &&
        !edit.effect &&
        (edit.tone || edit.colour) &&
        liftColour(edit.tone || edit.colour).lifted
      ) {
        notes?.glow.add(texture);
        return null;
      }
    }
    return sheetOpOf(edit, ref, {
      lift,
      lifted: notes?.lifted
        ? {
            add: (_name, colour) =>
              notes.lifted instanceof Map
                ? notes.lifted.set(texture, colour)
                : notes.lifted.add(texture),
          }
        : null,
    });
  };
}

/** Значения шейдера по блеску 0…1: от матового до зеркального (крайние точки — «Как в игре»+«Зеркало» окна «Интерьеров»). */
export function shaderOfGloss(gloss) {
  const g = Math.min(1, Math.max(0, Number(gloss) || 0));
  return {
    intensity: 0.05 + 0.85 * g,
    falloff: 40 + 260 * g,
    fresnel: 0.5 + 0.5 * g,
    reflect: 0.45 * g,
  };
}

/** Блеск модели: `levels` — `Map` лист → блеск 0…1. Как `shineModel` «Интерьеров проектов», но число, а не ступень. */
export function shineByGloss(bytes, levels) {
  let materials = [];
  try {
    materials =
      readDrawable(openResourceWith(new Uint8Array(bytes), inflateRaw), {
        inflateRaw,
        kind: "ydr",
      }).drawables[0]?.materials || [];
  } catch {
    return { bytes, shined: 0, sheets: [] };
  }
  const byGloss = new Map();
  const sheetOf = (material) =>
    String(material?.textures?.diffuse || "").toLowerCase();
  materials.forEach((material, index) => {
    const gloss = levels.get(sheetOf(material));
    if (gloss !== undefined)
      byGloss.set(gloss, [...(byGloss.get(gloss) || []), index]);
  });
  let current = bytes;
  let shined = 0;
  const sheets = new Set();
  for (const [gloss, shaders] of byGloss) {
    /* Модель с необычной группой шейдеров блеск не берёт: остаётся как есть, а не роняет установку. */
    try {
      const done = shineDrawable(current, { shaders, ...shaderOfGloss(gloss) });
      current = done.bytes;
      shined += done.shaders.length;
      for (const { index } of done.shaders)
        sheets.add(sheetOf(materials[index]));
    } catch {
      continue;
    }
  }
  /* `sheets` — листы, чьи материалы блеск взяли: чьего блеска нет ни в одной модели, о том говорит отчёт (`glossModelKind`). */
  return { bytes: current, shined, sheets: [...sheets].filter(Boolean) };
}

/** Листы модели (диффузные имена материалов): для цвета и блеска вещи. */
export function modelSheetNames(bytes) {
  try {
    const materials =
      readDrawable(openResourceWith(new Uint8Array(bytes), inflateRaw), {
        inflateRaw,
        kind: "ydr",
      }).drawables[0]?.materials || [];
    return [
      ...new Set(
        materials
          .map((material) =>
            String(material?.textures?.diffuse || "").toLowerCase(),
          )
          .filter(Boolean),
      ),
    ];
  } catch {
    return [];
  }
}

/** Свои картинки работы: `images.pictures[<имя>] = { data: base64 }` → `{ <имя>: { rgba, width, height } }` для `bakeFile`. Нужные обязаны прийти и читаться. */
export async function decodePictures(names, images) {
  const out = {};
  for (const name of names) {
    const data = images?.pictures?.[name]?.data;
    if (typeof data !== "string" || !data) throw refuse("noPicture", name);
    if (
      data.length > Math.ceil(PICTURE_LIMIT.bytes / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
    )
      throw refuse("badPicture", name);
    try {
      const { data: pixels, info } = await sharp(Buffer.from(data, "base64"), {
        failOn: "error",
        limitInputPixels: 64 * 1024 * 1024,
      })
        .rotate()
        .resize(PICTURE_LIMIT.side, PICTURE_LIMIT.side, {
          fit: "inside",
          withoutEnlargement: true,
        })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      out[name] = {
        rgba: new Uint8ClampedArray(
          pixels.buffer,
          pixels.byteOffset,
          pixels.length,
        ),
        width: info.width,
        height: info.height,
      };
    } catch {
      throw refuse("badPicture", name);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Вещи
 * ------------------------------------------------------------------ */

/** Ключ вещи работы: `<номер>` или `<помещение>:<номер>`. `null` — ключ негоден. */
export function parseEntityKey(key) {
  const match = /^(?:([a-z0-9_]{1,80}):)?(\d{1,5})$/i.exec(
    String(key || "").trim(),
  );
  if (!match) return null;
  const mlo = match[1]
    ? /^[0-9a-f]{8}$/i.test(match[1])
      ? Number.parseInt(match[1], 16) >>> 0
      : joaat(match[1]) >>> 0
    : null;
  return { mlo, index: Number(match[2]) };
}

/** Разбор файлов типов интерьера: имя файла (строчные) → `{ bytes, types }`; читается один раз. */
async function typesCache(list, read, readTypes) {
  const cache = new Map();
  for (const [name, at] of list) {
    if (!TYPES.test(name)) continue;
    const bytes = await read(at).catch(() => null);
    if (!bytes || !isResource(bytes)) continue;
    try {
      cache.set(name, {
        at,
        bytes: Buffer.from(bytes),
        types: readTypes(new Uint8Array(bytes)),
      });
    } catch {
      /* Типы, которых мы не читаем, правка не трогает. */
    }
  }
  return cache;
}

const mloOf = (cache, hash) => {
  for (const [name, item] of cache) {
    const archetype = item.types.archetypes.find(
      (entry) => entry.mlo && entry.name >>> 0 === hash >>> 0,
    );
    if (archetype) return { name, archetype, entities: mloEntities(archetype) };
  }
  return null;
};

/* ------------------------------------------------------------------ *
 * Сборка
 * ------------------------------------------------------------------ */

/**
 * Сколько байт занимают в update.rpf игры стоящие интерьеры серверов: установка заменяет прежний набор, и его место освободится.
 * Нечитаемое считается нулём (отказ выйдет осторожнее, не мягче).
 */
export async function installedServerInteriorsBytes({
  readState,
  stateDir,
  targetId,
}) {
  if (!targetId) return 0;
  const state = await readState({ stateDir });
  const entries =
    state?.targets?.[targetId]?.archives?.["update/update.rpf"]?.entries || {};
  let bytes = 0;
  for (const [entry, record] of Object.entries(entries)) {
    if (!/^x64\/astral\/astral_srv_[0-9a-f]{8}\.rpf\//.test(entry)) continue;
    const top = record?.layers?.at(-1);
    if (!top?.cachePath || !isServerInteriorsModId(top.modId)) continue;
    bytes += (await fs.stat(top.cachePath).catch(() => null))?.size || 0;
  }
  return bytes;
}

async function pruneOldPackages(directory, current) {
  const entries = await fs
    .readdir(directory, { withFileTypes: true })
    .catch(() => []);
  const packages = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const full = path.join(directory, entry.name);
    if (full === current) continue;
    const stat = await fs.stat(full).catch(() => null);
    if (stat) packages.push({ full, time: stat.mtimeMs });
  }
  packages.sort((a, b) => b.time - a.time);
  for (const stale of packages.slice(KEEP_PACKAGES - 1))
    await fs.rm(stale.full, { recursive: true, force: true }).catch(() => {});
}

/** Записи реестра интерьеров серверов плоским списком; модуль грузится по вызову (реестр генерируется отдельно). */
async function defaultRegistry() {
  const module =
    await import("@modovik/climb-contract/recolor/server-interiors/registry").catch(
      () => null,
    );
  return (module?.SERVER_INTERIOR_PROJECTS || []).flatMap(
    (project) => project.interiors || [],
  );
}

/* Что подменяют тесты: реестр, слой добавок, поиск интерьеров, чтение игры и папок, правка листов, блеск и листы модели, нативный хост, размер архива и состояние движка. */
const defaultTools = () => ({
  readState: inspectProfile,
  archiveSize: async (root) =>
    (await fs.stat(path.join(root, "update", "update.rpf")).catch(() => null))
      ?.size ?? null,
  /* Сколько update.rpf освободили бы дороги и растительность, уйдя в полосы (`update-room.js`): сборка не отказывает набору, которому место даст шаг «Применить». Подмена — тесты. */
  freeableBytes: async (options) =>
    (await import("../update-room.js")).movableUpdateBytes(options),
  /* Метка с числами к отказу «не хватает места»: что снять, с размерами (`update-room.js: markRoomRefusal`); модуль грузится по вызову. Подмена — тесты. */
  markRoom: async (error, options) =>
    (await import("../update-room.js")).markRoomRefusal(error, options),
  archiveSupport: provisionArchiveSupport,
  openGameNames,
  openReader: (root, keys) => lazyFolderReader(root, { keys }),
  registry: defaultRegistry,
  additionsOf: loadAdditions,
  locateUnits,
  bake: bakeFile,
  shine: shineByGloss,
  light: restyleDrawableLights,
  modelSheets: modelSheetNames,
  addEntities,
  itemCopy: buildItemCopy,
  itemTypes: growTypesWithCopies,
  differences: (bytes, base, name) =>
    structureDifferences(
      modelStructure(bytes, name),
      modelStructure(base, name),
    ),
  exteriorScene: defaultExteriorScene,
  /* Дальние виды здания (LOD, SLOD) — по описи набора; модуль грузится по вызову, на старте его нет. */
  exteriorLod: async (input) =>
    (await import("./exterior-lod.js")).buildExteriorLod(input),
  /* Одна строка в журнал приложения; модуль журнала грузится по вызову (на старте его здесь нет), сбой записи установку не ломает. */
  log: async (entry) => (await import("../app-log.js")).appLog.record(entry),
  openIndex: defaultOpenIndex,
  stockItems: openStockItems,
  readTypes: readMapTypes,
  patchEntities: patchMloEntities,
  compile: null,
});

/**
 * Пакет установки из работы «Интерьеры серверов». `input` — работа (`work.js`: `{ interiors: { <ключ реестра>: правки } }`), `gameRoot` —
 * папка GTA V Legacy, `images` — свои картинки листов. Возвращает `{ setId, manifest, packageRoot, project, payloadFiles, summary }` — то,
 * что ждёт служба наборов (`recolor-customizer.js`).
 */
export async function buildServerInteriorsPackage(
  input,
  stateDir,
  {
    gameRoot = "",
    onProgress = null,
    tools: overrides = {},
    keys: suppliedKeys = null,
    targetId = "",
    images = null,
    compile = null,
    /* Сухой сбор: всё считается как при установке (файлы, отчёт, место в update.rpf), но пакета на диске нет — для сухого плана окна. */
    dryRun = false,
  } = {},
) {
  const tools = { ...defaultTools(), ...overrides };
  const project = normalizeServerInteriorsWork(input);
  const root = String(gameRoot || "").trim();
  const registry = new Map(
    (await tools.registry()).map((entry) => [entry.key, entry]),
  );

  /* Задачи: ключ реестра → правки. Слой добавок значит что-то, только если он есть у интерьера. */
  const jobs = [];
  for (const [key, work] of Object.entries(project.interiors).sort(
    ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0),
  )) {
    const entry = registry.get(key);
    if (!entry) throw refuse("noRegistry", key);
    const additions = work.additions === true && Boolean(entry.additions);
    const exterior =
      Object.keys(work.exterior?.entities || {}).length +
        Object.keys(work.exterior?.sheets || {}).length >
      0;
    if (
      !Object.keys(work.entities).length &&
      !Object.keys(work.sheets).length &&
      !(work.models || []).length &&
      !(work.gameObjects || []).length &&
      !work.light &&
      !additions &&
      !exterior
    )
      continue;
    if (!entry.interiorId) throw refuse("noId", entry.title || key);
    jobs.push({ key, entry, work, additions, label: entry.title || key });
  }
  /* Один номер интерьера — одно задание: у двух записей реестра один контейнер. Правки сводятся; противоречие — отказ словами. */
  const merged = [];
  for (const job of jobs) {
    const same = merged.find(
      (item) => item.entry.interiorId === job.entry.interiorId,
    );
    if (!same) {
      merged.push(job);
      continue;
    }
    mergeJobs(same, job);
  }
  jobs.length = 0;
  jobs.push(...merged);
  if (!jobs.length) throw refuse("nothing");
  if (jobs.length > SERVER_INTERIORS_MAX_UNITS)
    throw refuse("tooMany", SERVER_INTERIORS_MAX_UNITS);
  if (!root || !path.isAbsolute(root)) throw refuse("noGame");

  const keysDirectory = await archiveKeysDirectory({
    keys: suppliedKeys,
    stateDir,
    provision: tools.archiveSupport,
  });
  const keys = keysDirectory
    ? await keysFromDirectory(keysDirectory).catch(() => null)
    : null;
  const directory = path.join(stateDir, "server-interiors");
  const game = await tools
    .openGameNames(root, {
      keys,
      cacheFile: path.join(directory, "game-names.json"),
    })
    .catch(() => null);
  if (!game) throw refuse("noGame");

  /* Свои картинки — до тяжёлой работы: нет картинки — отказ сразу, а не после чтения сотен МБ. */
  const pictureNames = [
    ...new Set(
      jobs.flatMap((job) =>
        [
          ...Object.values(job.work.sheets),
          ...Object.values(job.work.exterior?.sheets || {}),
        ]
          .flatMap((edit) => [
            edit.picture,
            edit.finish?.mode === "image" ? edit.finish.image.asset : null,
          ])
          .filter(Boolean),
      ),
    ),
  ].sort();
  const pictures = await (tools.decodePictures || decodePictures)(
    pictureNames,
    images,
  );
  const finishSources = finishSourcesOf(pictures);

  const { found, sources } = await tools.locateUnits(
    jobs.map((job) => job.entry.interiorId),
    stateDir,
    root,
    tools,
  );
  for (const job of jobs) {
    job.found = found.get(job.entry.interiorId) || null;
    if (!job.found) throw refuse("noInterior", job.label);
    job.source = sources.find(
      (item) => item.id === job.found.unit.internal.sourceId,
    );
    if (!job.source) throw refuse("noInterior", job.label);
  }
  const candidates = jobs.reduce(
    (sum, job) => sum + installList(job.found.unit).size,
    0,
  );
  if (candidates > SERVER_INTERIORS_MAX_FILES * 4)
    throw refuse("tooManyFiles", candidates, SERVER_INTERIORS_MAX_FILES);

  const archiveBytes = await tools.archiveSize(root);
  const released =
    archiveBytes === null
      ? 0
      : await installedServerInteriorsBytes({
          readState: tools.readState,
          stateDir,
          targetId,
        }).catch(() => 0);
  /* Дороги и растительность, что уйдут в полосы перед установкой (`update-room.js`), тоже освобождают место: основные файлы встанут, а не откажут на сборке.
     Дальние виды (необязательные) без этого запаса: ради них дороги не пересобираются. */
  const freeable =
    archiveBytes === null
      ? 0
      : await tools.freeableBytes({ stateDir, targetId }).catch(() => 0);
  const roomFor = (wantedBytes, extraBytes = 0) =>
    archiveBytes === null
      ? null
      : rpf7Room({
          archiveBytes,
          releasedBytes: released + extraBytes,
          wantedBytes,
        });
  const assertRoom = async (wantedBytes) => {
    const room = roomFor(wantedBytes, freeable);
    if (room && !room.fits)
      throw await tools.markRoom(
        refuse(
          "archiveFull",
          Math.ceil(wantedBytes / MB),
          Math.floor(room.freeBytes / MB),
          Math.ceil(room.archiveBytes / MB),
          Math.floor(room.limitBytes / MB),
        ),
        {
          stateDir,
          targetId,
          wantedBytes,
          archiveBytes,
          releasedBytes: released + freeable,
          readState: tools.readState,
        },
      );
  };

  const temporary = path.join(directory, "packages", `build-${randomUUID()}`);
  const readers = new Map();
  /* Оглавление игры и свои части здания — один раз на сборку (чтение мира — минуты). */
  let exteriorIndex = null;
  /* Штатные вещи для своих копий (`stock-items.js`): открываются на первой такой вещи, закрываются в конце сборки. */
  let stockItems = null;
  const exteriorParts = new Map();
  /* Читатель — по корню файлов интерьера: у пака с CDN Astral это папка самого пака, а не весь источник. */
  const readerOf = (job) => {
    const at = unitRoot(job.found.unit, job.source);
    if (!readers.has(at)) readers.set(at, tools.openReader(at, keys));
    return readers.get(at);
  };
  const compileHost = compile || tools.compile;
  try {
    const claimed = new Map();
    /*
     * Файлы игры штатного прохода, уже поставленные интерьером раньше по ключу (обзор 04.12, находка 5): имя → байты игры, сводные правки листов,
     * чьи байты, у кого лежит. Следующий интерьер с листами того же файла дописывает свои листы в этот же файл, а не кладёт второй.
     */
    const stockPlaced = new Map();
    const units = [];
    const summary = [];
    /* Дальние виды зданий (`far`): кладутся после всех HD-файлов и только если влезают (см. «Дальние виды» ниже). */
    const farGroups = [];
    let total = 0;
    let done = 0;
    let fileCount = 0;

    for (const job of jobs) {
      const { unit } = job.found;
      const list = installList(unit);
      const reader = await readerOf(job);
      const read = (at) => reader.read(at);
      const report = {
        key: job.key,
        id: unit.id,
        label: job.label,
        files: 0,
        bytes: 0,
        sheets: 0,
        shined: 0,
        lights: 0,
        lightModels: 0,
        hidden: 0,
        additions: 0,
        dependencies: 0,
        overridesGame: [],
        unexpressed: [],
        exterior: 0,
        farFiles: 0,
        skipped: [],
        sharedSheets: [],
        container: serverInteriorContainer(unit.id),
      };
      for (const [sheet, over] of cutSheetFiles(input, job.keys || [job.key]))
        report.skipped.push(
          skipRecord(
            "sheetFilesCut",
            `лист ${sheet}`,
            [sheet, over, SERVER_INTERIORS_SHEET_FILES_LIMIT],
            sheet,
          ),
        );
      const out = new Map();
      /* Файлы игры, где листы этого интерьера легли в файл другого интерьера (находка 5). */
      let sharedInto = 0;

      /* ---- Листы и блеск: правки листов работы + листы и блеск вещей ---- */
      const sheetEdits = new Map(
        Object.entries(job.work.sheets).map(([name, edit]) => [
          name.toLowerCase(),
          edit,
        ]),
      );
      const globalGloss = new Map(
        [...sheetEdits]
          .filter(([, edit]) => edit.gloss !== undefined)
          .map(([name, edit]) => [name, edit.gloss]),
      );
      const modelGloss = new Map();
      /* Листы, чьи материалы блеск взяли хоть в одной модели, и вещи, которым блеск просили: чей блеск не лёг никуда — называется в отчёте. */
      const shinedSheets = new Set();
      const glossAsked = [];

      /* ---- Типы: вещи по номерам, слой добавок ---- */
      /* Политика арены: у Majestic правки типов выключены по умолчанию. */
      const guardOn = guardActive(job.entry.project);
      const ytypOn = ytypEditsAllowed(job.entry.project);
      const ytypBlocked = { hidden: 0, additions: 0, items: 0 };
      const ytypBlockedTotal = () =>
        ytypBlocked.hidden + ytypBlocked.additions + ytypBlocked.items;
      /* Облики одиночных вещей (`item-copies.js`): вещи с `own`, прошедшие проверки ниже. */
      const itemRequests = [];
      const typeEntries =
        Object.keys(job.work.entities).length || job.additions
          ? await typesCache(list, read, tools.readTypes)
          : new Map();
      const hides = new Map();
      const modelFiles = new Map();
      for (const [name] of list)
        if (/\.(ydr|yft)$/i.test(name))
          modelFiles.set(joaat(stemOf(name)) >>> 0, name);
      const archetypeRecord = (hash) => {
        for (const item of typeEntries.values()) {
          const archetype = item.types.archetypes.find(
            (entry) => entry.name >>> 0 === hash >>> 0,
          );
          if (archetype) return archetype;
        }
        return null;
      };
      const modelOfArchetype = (hash) => {
        const archetype = archetypeRecord(hash);
        return archetype
          ? modelFiles.get((archetype.assetName || archetype.name) >>> 0) ||
              null
          : null;
      };
      /* Словари листов вещи: файлы `.ytd` папки интерьера с именем словаря архетипа. */
      const dictionaryFiles = new Map();
      for (const [name] of list)
        if (/\.ytd$/i.test(name))
          dictionaryFiles.set(joaat(stemOf(name)) >>> 0, name);
      /* Оболочка помещения (стены, пол, потолок) не прячется никогда: номера считаются один раз на помещение (`shell.js`). */
      const shellCache = new Map();
      const shellOf = (place) => {
        if (!shellCache.has(place.archetype))
          shellCache.set(
            place.archetype,
            shellEntityIndexes({
              entities: place.entities,
              archetypeOf: archetypeRecord,
              modelOf: (hash) => modelOfArchetype(hash) || "",
            }),
          );
        return shellCache.get(place.archetype);
      };
      /* Модели в паке нет — вещь штатная: модель, листы и архетип из игры. Тип, объявленный паком, при этом старше штатного. */
      const itemModelOf = async (hash) => {
        const archetype = archetypeRecord(hash);
        const file = archetype
          ? modelFiles.get((archetype.assetName || archetype.name) >>> 0) ||
            null
          : null;
        if (file) {
          const dictionary = archetype.textureDictionary
            ? dictionaryFiles.get(archetype.textureDictionary >>> 0)
            : null;
          return { file, dictionaries: dictionary ? [dictionary] : [] };
        }
        const stock = await (await (stockItems ||= tools.stockItems(root, {
          keys,
          directory,
        }))).item(archetype ? archetype.assetName || archetype.name : hash);
        if (!stock) return { reason: "stock" };
        return stock.file && archetype ? { ...stock, archetype } : stock;
      };
      for (const [key, edit] of Object.entries(job.work.entities)) {
        const parsed = parseEntityKey(key);
        if (!parsed) throw refuse("badEntity", key, job.label);
        const hash = parsed.mlo ?? unit.mlo[0]?.hash;
        const place = hash === undefined ? null : mloOf(typeEntries, hash);
        const entity = place?.entities[parsed.index];
        if (!entity) {
          report.skipped.push(skipRecord("missing", key));
          continue;
        }
        /* Место вещи в файле типов: своя или из набора сущностей (`mloEntitySlot`), считается по типам пака до любых правок. */
        const slot = mloEntitySlot(place.archetype, parsed.index);
        if (edit.hidden && !ytypOn) ytypBlocked.hidden += 1;
        else if (edit.hidden) {
          if (shellOf(place).has(parsed.index))
            report.skipped.push(skipRecord("shellHide", key));
          else {
            const perMlo = hides.get(place.name) || new Map();
            perMlo.set(parsed.index, {
              index: slot.at,
              ...(slot.set === null ? {} : { set: slot.set }),
              expect: entity.archetype >>> 0,
              lodDist: HIDDEN_LOD,
              mlo: place.archetype.name >>> 0,
            });
            hides.set(place.name, perMlo);
          }
        }
        /* Облик ОДНОЙ вещи (`entities[k].own`): копия модели и правка типов — там, где правки типов включены; спрятанная вещь облика не получает. */
        if (edit.own && !edit.hidden) {
          const archetype = archetypeRecord(entity.archetype);
          if (!ytypOn) ytypBlocked.items += 1;
          else
            itemRequests.push({
              key,
              index: parsed.index,
              slot,
              place,
              entity,
              own: edit.own,
              ...(archetype
                ? {
                    original: archetype,
                    bounds: {
                      min: [...(archetype.bbMin || [-0.5, -0.5, -0.5])],
                      max: [...(archetype.bbMax || [0.5, 0.5, 0.5])],
                    },
                  }
                : {}),
            });
        }
        if (edit.colour !== undefined || edit.gloss !== undefined) {
          const file = modelOfArchetype(entity.archetype);
          if (!file) {
            report.skipped.push(skipRecord("vanilla", key));
            continue;
          }
          const bytes = await read(list.get(file)).catch(() => null);
          const names = bytes ? tools.modelSheets(bytes, file) : [];
          if (!names.length) {
            report.skipped.push(skipRecord("unreadSheets", key));
            continue;
          }
          if (edit.colour !== undefined)
            for (const sheet of names) {
              if (!sheetEdits.has(sheet))
                sheetEdits.set(sheet, { colour: edit.colour });
              else if (sheetEdits.get(sheet).colour === undefined)
                sheetEdits.set(sheet, {
                  ...sheetEdits.get(sheet),
                  colour: edit.colour,
                });
              report.sharedSheets.push(sheet);
            }
          if (edit.gloss !== undefined) {
            const levels = modelGloss.get(file) || new Map();
            for (const sheet of names) levels.set(sheet, edit.gloss);
            modelGloss.set(file, levels);
            glossAsked.push({ key, sheets: names });
          }
        }
      }

      const additionItems = [];
      /* Записи «только показ» (`previewOnly`) в типы не пишутся ни при каких правках типов и называются своей причиной, а не «заблокировано» —
         и тогда, когда переключатель выключен: человек видит их в кадре. */
      const layer = job.entry.additions
        ? await tools.additionsOf(job.entry.additions)
        : null;
      if (job.additions && !Array.isArray(layer))
        throw refuse("noLayer", job.entry.additions, job.label);
      const writable = (layer || []).filter((raw) => raw?.previewOnly !== true);
      const shownOnly = (layer || []).length - writable.length;
      if (shownOnly)
        report.unexpressed.push({
          kind: "additionsShownOnly",
          interior: job.label,
          count: shownOnly,
        });
      if (job.additions && writable.length && !ytypOn)
        ytypBlocked.additions += 1;
      else if (job.additions)
        for (const raw of writable) {
          const item = normalizeAddition(raw);
          if (!item) throw refuse("badAddition", job.label);
          additionItems.push(item);
        }
      const addsByMlo = new Map();
      for (const item of additionItems) {
        const hash =
          item.mloHash ??
          (item.mlo ? joaat(item.mlo) >>> 0 : unit.mlo[0]?.hash >>> 0);
        if (!unit.mlo.some((mlo) => mlo.hash >>> 0 === hash))
          throw refuse("noMlo", item.mlo || "—", job.label);
        addsByMlo.set(hash, [...(addsByMlo.get(hash) || []), item]);
      }

      /*
       * Корпус снаружи у здания из карт самого пака (`kind: "pack"`): его листы — те же файлы пака, правка листов ложится в общий проход ниже.
       * Штатное здание из мира (`kind: "game"`) — отдельный проход по файлам игры.
       */
      /* Общие листы здания (`exterior.sharedSheets`) не красятся ни здесь, ни в проходе по файлам игры. */
      const guarded = withoutSharedSheets(
        job.work.exterior || { entities: {}, sheets: {} },
        job.entry.exterior?.sharedSheets,
      );
      const exteriorEdits = guarded.edits;
      for (const skip of guarded.skipped)
        report.skipped.push(skipRecord(skip.kind, skip.entity, [], skip.name));
      const exteriorPlace = exteriorPlaceOf(job.entry);
      if (!exteriorPlace || job.entry.exterior?.kind === "pack+game") {
        for (const [name, edit] of Object.entries(exteriorEdits.sheets || {}))
          if (!sheetEdits.has(name.toLowerCase()))
            sheetEdits.set(name.toLowerCase(), edit);
        for (const key of exteriorPlace
          ? []
          : Object.keys(exteriorEdits.entities || {}))
          report.skipped.push(
            skipRecord("packExterior", `снаружи ${key}`, [], key),
          );
      }

      /* ---- Файлы листов и моделей ---- */
      const wantsSheets =
        sheetEdits.size > 0 || globalGloss.size > 0 || modelGloss.size > 0;
      /* Свет ламп моделей (`light-patch.js`): правятся только `.ydr`, остальные файлы ради него не читаются. */
      const lightChange = lightChangeOf(job.work.light);
      /* Запреты арены: наложения не красятся, свечение не заливается чёрным, цвет крупных листов Majestic не темнее порога. */
      const notes = { overlay: new Set(), glow: new Set(), lifted: new Map() };
      const picker = guardedSheetPicker(sheetEdits, {
        lift: guardOn,
        notes,
        alphaOf: tools.alphaOf,
      });
      /* Мельчайший мип, общий с соседним листом пака, остаётся как в игре: иначе не ставился бы весь лист (лист стула казино). */
      const bakeOptions = { images: pictures, sources: finishSources, keepTinyTail: true };
      const pixelOps = [...sheetEdits.values()].some(paintsPixels);
      /* Листы, чьё запекание упало в файле (`baked.skippedNames`), и листы, что легли хоть в один файл: потерянный — упавший и не лёгший нигде (общий и HD-словарь делят листы). */
      const bakedSheets = new Set();
      const failedSheets = new Set();
      const noteBaked = (baked) => {
        for (const sheet of baked.textures || [])
          bakedSheets.add(String(sheet?.name ?? sheet).toLowerCase());
        for (const sheet of baked.skippedNames || [])
          failedSheets.add(String(sheet).toLowerCase());
      };
      for (const [name, at] of [...list].sort(([a], [b]) =>
        a < b ? -1 : a > b ? 1 : 0,
      )) {
        onProgress?.({ step: "server-interiors", done, total: candidates });
        done += 1;
        if (!SHEETS.test(name)) continue;
        if (!wantsSheets && !(lightChange && MODEL.test(name))) continue;
        const bytes = await read(at).catch(() => null);
        if (!bytes) throw refuse("noFile", name, job.label);
        if (!isResource(bytes)) throw refuse("notResource", name, job.label);
        if (bytes.length > SERVER_INTERIORS_MAX_FILE_BYTES)
          throw refuse("tooBigFile", name, job.label, megabytes(bytes.length));
        let current = bytes;
        let painted = 0;
        let shined = 0;
        const levels = new Map([
          ...globalGloss,
          ...(modelGloss.get(name) || []),
        ]);
        if (MODEL.test(name) && levels.size) {
          const lit = tools.shine(current, levels);
          current = lit.bytes;
          shined = lit.shined;
          for (const sheet of lit.sheets ??
            (lit.shined ? [...levels.keys()] : []))
            shinedSheets.add(sheet);
        }
        if (pixelOps && BAKED.test(name)) {
          const baked = await tools.bake(current, name, picker, bakeOptions);
          noteBaked(baked);
          if (baked.textures.length) {
            current = baked.bytes;
            painted = baked.textures.length;
          }
        }
        let lit = 0;
        if (lightChange && MODEL.test(name)) {
          const lighted = tools.light(current, lightChange);
          if (lighted.lights) {
            current = lighted.bytes;
            lit = lighted.lights;
          }
        }
        if (!painted && !shined && !lit) continue;
        const guarded = await guardModel({
          tools,
          active: guardOn,
          name,
          base: bytes,
          current,
          painted,
          shined,
          lit,
          label: job.label,
          unexpressed: report.unexpressed,
          replay: async () => {
            if (!pixelOps || !BAKED.test(name)) return null;
            const again = await tools.bake(bytes, name, picker, bakeOptions);
            return again.textures.length
              ? { bytes: again.bytes, painted: again.textures.length }
              : null;
          },
        });
        if (!guarded) continue;
        out.set(name, {
          bytes: guarded.current,
          painted: guarded.painted,
          shined: guarded.shined,
          lit: guarded.lit,
        });
      }
      /*
       * Листы штатных моделей на месте (ТЗ владельца 03.12.2026, решение ведущей: без копии модели и без правки `.ytyp`). Окно пишет у правки листа
       * штатной вещи `files` — свои файлы штатных моделей интерьера, где этот лист лежит (сцена знает файл каждого листа: модель `.ydr`/`.yft` с вшитыми
       * листами, словарь её типа с чёткой парой `+hi`, словарь с именем модели). Установка читает только эти файлы (находка ведущей 04.12: прежде — все
       * свои файлы всех штатных моделей помещения, сотни разборов в казино) и только если файл свой у штатной модели этого интерьера (`stock-items.js`,
       * `sheetsOf`): родители словаря и `mapdetail` носят многие модели игры. Перекрашенная копия файла игры встаёт под тем же именем в контейнер
       * интерьера, как листы здания «Снаружи». Файл не прочитался, больше предела, не запёкся или не прошёл сторож строения — строка отчёта у его
       * листов, остальное ставится. Лист без `files` (страница «Листы», старый черновик) штатным проходом не красится.
       */
      const stockFiles = new Map();
      for (const [sheet, edit] of sheetEdits) {
        if (!paintsPixels(edit) || !edit.files?.length) continue;
        for (const file of edit.files) {
          if (!stockFiles.has(file)) stockFiles.set(file, new Map());
          stockFiles.get(file).set(sheet, edit);
        }
      }
      /*
       * Файл, где лист не встал, хотя окно видело его там (стенд 11b, 04.12.2026): чужой, не прочитался, больше предела, сторож строения, запекание
       * не приняло или листа в нём нет. Лёг лист в другой файл — строка «лёг не на все вещи» с этим файлом: у вещей из него лист как в игре.
       */
      const stockMiss = new Map();
      const missIn = (sheets, file) => {
        for (const sheet of sheets)
          if (!stockMiss.has(sheet)) stockMiss.set(sheet, file);
      };
      /* Почему лист не лёг: первая причина на лист — одна строка отчёта (находка ведущей 5). */
      const stockWhy = new Map();
      const stockBlame = (sheets, kind, ...args) => {
        missIn(sheets, args[0]);
        for (const sheet of sheets)
          if (!stockWhy.has(sheet))
            stockWhy.set(
              sheet,
              skipRecord(kind, `лист ${sheet}`, [sheet, ...args], sheet),
            );
      };
      const stockOn = Boolean(root) && stockSheetsAllowed();
      if (stockFiles.size && stockOn) {
        const types = typeEntries.size
          ? typeEntries
          : await typesCache(list, read, tools.readTypes);
        const recordIn = (hash) => {
          for (const item of types.values()) {
            const found = item.types.archetypes.find(
              (entry) => !entry.mlo && entry.name >>> 0 === hash >>> 0,
            );
            if (found) return found;
          }
          return null;
        };
        /* Модели в паке нет — вещь штатная; тип, объявленный паком, называет модель своим `assetName`. */
        const stockHashes = new Set();
        const consider = (hash) => {
          const archetype = recordIn(hash);
          const model = archetype
            ? (archetype.assetName || archetype.name) >>> 0
            : hash >>> 0;
          if (!modelFiles.has(model)) stockHashes.add(model);
        };
        for (const mlo of unit.mlo)
          for (const entity of mloOf(types, mlo.hash)?.entities || [])
            consider(entity.archetype);
        for (const raw of layer || [])
          if (raw?.archetype) consider(joaat(String(raw.archetype)) >>> 0);
        const stock = stockHashes.size
          ? await (stockItems ||= tools.stockItems(root, { keys, directory }))
          : null;
        /* Чей файл: свой у штатной модели интерьера — читается; только общий у неё (родитель словаря типа, `mapdetail`) — строкой. Разбора файлов здесь нет. */
        const readers = new Map();
        const sharedFiles = new Set();
        for (const hash of [...stockHashes].sort((a, b) => a - b)) {
          if (readers.size === stockFiles.size) break;
          const found = stock?.sheetsOf
            ? await stock.sheetsOf(hash).catch(() => null)
            : null;
          for (const name of found?.own || [])
            if (stockFiles.has(name) && !readers.has(name))
              readers.set(name, found.read);
          for (const name of found?.shared || [])
            if (stockFiles.has(name)) sharedFiles.add(name);
        }
        for (const [name, edits] of [...stockFiles].sort(([a], [b]) =>
          a < b ? -1 : a > b ? 1 : 0,
        )) {
          const sheets = [...edits.keys()].sort();
          /* Файл с этим именем есть у пака: основа он, его листы прошли проход пака. */
          if (list.has(name) || out.has(name)) continue;
          const readFile = readers.get(name);
          if (!readFile || !SHEETS.test(name)) {
            stockBlame(
              sheets,
              sharedFiles.has(name) && !readFile
                ? "stockSheetShared"
                : "stockSheetLost",
              name,
            );
            continue;
          }
          const bytes = await readFile(name).catch(() => null);
          if (!bytes || !isResource(bytes)) {
            stockBlame(sheets, "stockSheetFile", name);
            continue;
          }
          if (bytes.length > SERVER_INTERIORS_MAX_FILE_BYTES) {
            stockBlame(sheets, "stockSheetBig", name, megabytes(bytes.length));
            continue;
          }
          /*
           * Файл уже поставил интерьер раньше по ключу (находка 5): листы сводятся, файл пекётся заново из байтов игры со сводными листами и встаёт
           * на место прежнего. Один лист по-разному — отказ словами про лист: в игре файл один на всех, молча брать одну из правок нельзя. Файл,
           * который тот интерьер менял не только листами (блеск, «Снаружи»), не сводится — прежний отказ `clash` ниже.
           */
          const placed = stockPlaced.get(name);
          const merge = Boolean(placed?.owner && !placed.locked);
          if (merge)
            for (const [sheet, edit] of edits) {
              const before = placed.edits.get(sheet);
              if (
                before &&
                JSON.stringify(before, withoutFiles) !==
                  JSON.stringify(edit, withoutFiles)
              )
                throw refuse(
                  "stockClash",
                  sheet,
                  name,
                  placed.owner.label,
                  job.label,
                );
            }
          const fileEdits = merge ? new Map([...placed.edits, ...edits]) : edits;
          const base = merge ? placed.base : bytes;
          /* Пикер файла знает только листы, что окно нашло в этом файле (находка ведущей 7): одноимённый лист другого файла здесь не красится. */
          const filePicker = guardedSheetPicker(fileEdits, {
            lift: guardOn,
            notes,
            alphaOf: tools.alphaOf,
          });
          let baked;
          try {
            baked = await tools.bake(base, name, filePicker, bakeOptions);
          } catch {
            /* Файл игры не разобрался: его листы — строкой, остальные файлы и интерьеры ставятся. */
            stockBlame(sheets, "stockSheetFile", name);
            continue;
          }
          for (const sheet of baked.skippedNames || [])
            failedSheets.add(String(sheet).toLowerCase());
          if (!baked.textures.length) {
            missIn(sheets, name);
            continue;
          }
          /* Файл игры переписан на месте: сторож строения — на любом сервере (находка ведущей 10), не только у арены Majestic. */
          const guarded = await guardModel({
            tools,
            active: true,
            name,
            base,
            current: baked.bytes,
            painted: baked.textures.length,
            shined: 0,
            label: job.label,
            unexpressed: report.unexpressed,
            replay: async () => null,
          });
          if (!guarded) {
            stockBlame(sheets, "stockSheetGuard", name);
            continue;
          }
          const landed = new Set(
            baked.textures.map((sheet) =>
              String(sheet?.name ?? sheet).toLowerCase(),
            ),
          );
          const mine = sheets.filter((sheet) => landed.has(sheet));
          for (const sheet of mine) bakedSheets.add(sheet);
          missIn(
            sheets.filter((sheet) => !landed.has(sheet)),
            name,
          );
          if (merge) {
            if (!mine.length) continue;
            await placed.replace(guarded.current);
            placed.edits = fileEdits;
            sharedInto += 1;
            report.sheets += mine.length;
            report.skipped.push(
              skipRecord(
                "stockFileShared",
                name,
                [name, placed.owner.label],
                name,
              ),
            );
            continue;
          }
          out.set(name, {
            bytes: guarded.current,
            painted: guarded.painted,
            shined: 0,
            game: true,
            stock: true,
          });
          if (!placed)
            stockPlaced.set(name, {
              base: bytes,
              edits: new Map(edits),
              bytes: guarded.current,
              owner: null,
              locked: false,
            });
        }
      }
      /*
       * Лист, что меняет пиксели и не лёг ни в один файл, — одной строкой со своей причиной (находка ведущей 5): наложение и свечение называет
       * `noteSheets`, упавшее запекание — `sheetSkipped` ниже, файл штатной вещи — его причина, лист из файлов окна, которого в файле нет, — `stockSheetMissing`;
       * ни в паке, ни у штатных вещей — `sheetOrphan`. Выключатель штатных вещей выключен — как в альфе 132, без этих строк.
       */
      /*
       * Листы здания pack+game, скопированные в общий проход (выше): лист, что лежит только в файлах игры, красит проход «Снаружи» ниже, и о не
       * лёгших там говорит он сам (`planExterior`). Здесь их нет — иначе ложная строка «не нашёлся» у покрашенного листа (обзор 04.12, находка 3).
       */
      const exteriorCopied = new Set(
        exteriorPlace
          ? Object.entries(exteriorEdits.sheets || {})
              .filter(
                ([name, edit]) => sheetEdits.get(name.toLowerCase()) === edit,
              )
              .map(([name]) => name.toLowerCase())
          : [],
      );
      if (stockOn)
        for (const [sheet, edit] of [...sheetEdits].sort(([a], [b]) =>
          a < b ? -1 : a > b ? 1 : 0,
        )) {
          if (!paintsPixels(edit)) continue;
          if (exteriorCopied.has(sheet)) continue;
          if (bakedSheets.has(sheet)) {
            /* Лёг не на все вещи: у вещей из файла, где лист не встал, он как в игре — одной строкой (стенд 11b, 04.12.2026). */
            if (stockMiss.has(sheet))
              report.skipped.push(
                skipRecord(
                  "stockSheetPartial",
                  `лист ${sheet}`,
                  [sheet, stockMiss.get(sheet)],
                  sheet,
                ),
              );
            continue;
          }
          if (failedSheets.has(sheet)) continue;
          if (notes.overlay.has(sheet) || notes.glow.has(sheet)) continue;
          report.skipped.push(
            stockWhy.get(sheet) ||
              (edit.files?.length
                ? skipRecord(
                    "stockSheetMissing",
                    `лист ${sheet}`,
                    [sheet, edit.files[0]],
                    sheet,
                  )
                : skipRecord("sheetOrphan", `лист ${sheet}`, [sheet], sheet)),
          );
        }
      noteSheets(report, job.label, notes);
      /* Лист, чьё запекание упало и что не лёг нигде, — словами, а не молча (находка прогона 23). */
      for (const sheet of [...failedSheets].sort())
        if (
          !bakedSheets.has(sheet) &&
          paintsPixels(sheetEdits.get(sheet) || {})
        )
          report.skipped.push(
            skipRecord("sheetSkipped", `лист ${sheet}`, [sheet], sheet),
          );
      /* Блеск, что не лёг ни в одну модель: у листа нет моделей `.ydr` с блеском (`.yft`, `.ydd`, шейдер без блеска) — молча не теряется. */
      for (const sheet of globalGloss.keys())
        if (!shinedSheets.has(sheet))
          report.skipped.push(
            skipRecord("glossModelKind", `лист ${sheet}`, [], sheet),
          );
      for (const { key, sheets } of glossAsked)
        if (!sheets.some((sheet) => shinedSheets.has(sheet)))
          report.skipped.push(skipRecord("glossModelKind", key));

      /* ---- Файлы типов: спрятанные вещи и слой добавок ---- */
      for (const [name, item] of typeEntries) {
        const mine = [...addsByMlo].filter(([hash]) =>
          item.types.archetypes.some(
            (entry) => entry.mlo && entry.name >>> 0 === hash,
          ),
        );
        const hidden = [...(hides.get(name)?.values() || [])];
        if (!mine.length && !hidden.length) continue;
        if (!isResource(item.bytes))
          throw refuse("notResource", name, job.label);
        let bytes = item.bytes;
        for (const [hash, items] of mine) {
          const grown = await tools.addEntities(bytes, {
            mloHash: hash,
            items,
            compile: compileHost,
            work: path.join(
              temporary,
              "work",
              unit.id,
              stemOf(name),
              hex8(hash),
            ),
          });
          bytes = Buffer.from(grown.bytes);
          report.additions += grown.added.length;
          for (const added of grown.added)
            if (
              added.expectedRoom &&
              added.room &&
              added.expectedRoom.toLowerCase() !== added.room.toLowerCase()
            )
              report.skipped.push(
                skipRecord("extraRoom", added.archetype, [
                  added.room,
                  added.expectedRoom,
                ]),
              );
        }
        if (hidden.length) {
          const byMlo = new Map();
          for (const hide of hidden)
            byMlo.set(hide.mlo, [
              ...(byMlo.get(hide.mlo) || []),
              {
                index: hide.index,
                ...(hide.set === undefined ? {} : { set: hide.set }),
                expect: hide.expect,
                lodDist: hide.lodDist,
              },
            ]);
          bytes = Buffer.from(
            tools.patchEntities(
              bytes,
              [...byMlo].map(([mlo, entities]) => ({ mlo, entities })),
            ),
          );
          report.hidden += hidden.length;
        }
        out.set(name, { bytes, painted: 0, shined: 0 });
      }

      /* ---- Облики одиночных вещей: копии моделей и перенаправленные сущности (`item-copies.js`) ---- */
      if (itemRequests.length)
        await addItemCopies({
          unit,
          list,
          read,
          out,
          report,
          compile: compileHost,
          work: path.join(temporary, "work", unit.id, "items"),
          requests: itemRequests,
          modelOf: itemModelOf,
          typeBytes: (name) => typeEntries.get(name).bytes,
          tools,
        });

      /* ---- Корпус здания из игры: изменённые копии файлов игры (или сервера, если он подменяет файл) ---- */
      const exteriorWanted =
        exteriorPlace &&
        Object.keys(exteriorEdits.entities || {}).length +
          Object.keys(exteriorEdits.sheets || {}).length >
          0;
      if (exteriorWanted) {
        const gameIndex = await (exteriorIndex ||= tools.openIndex(root, {
          keys,
          directory,
        }));
        const parts = await (exteriorParts.get(job.key) ||
          exteriorParts
            .set(
              job.key,
              /* Здание, что подменяет пак: части — по моделям пака, тем же отбором `list`. */
              readPackOverrides({
                names: exteriorPackNames(exteriorPlace.key),
                list,
                read,
              }).then((overrides) =>
                tools.exteriorScene({
                  place: exteriorPlace,
                  index: gameIndex,
                  entry: job.entry,
                  overrides,
                }),
              ),
            )
            .get(job.key));
        const plan = planExterior({
          edits: exteriorEdits,
          parts,
          shared: job.entry.exterior?.sharedSheets,
          lookup: (name) =>
            list.has(name.toLowerCase())
              ? list.get(name.toLowerCase())
              : gameIndex.lookup(name),
        });
        for (const skip of plan.skipped)
          report.skipped.push(
            skipRecord(skip.kind, skip.entity, [], skip.name),
          );
        /* Снаружи порог яркости не нужен (чёрная плита у здания видна), наложения и свечение — те же запреты. */
        const extNotes = {
          overlay: new Set(),
          glow: new Set(),
          lifted: new Map(),
        };
        const extPicker = guardedSheetPicker(plan.sheetEdits, {
          lift: false,
          notes: extNotes,
          alphaOf: tools.alphaOf,
        });
        const extOptions = { images: pictures, sources: finishSources, keepTinyTail: true };
        const extPixels = [...plan.sheetEdits.values()].some(paintsPixels);
        const shinedOutside = new Set();
        let exteriorFiles = 0;
        for (const [name, address] of [...plan.files].sort(([a], [b]) =>
          a < b ? -1 : a > b ? 1 : 0,
        )) {
          if (!SHEETS.test(name)) continue;
          /*
           * Файл уже поставлен внутри (тот же словарь у штатной вещи интерьера и у здания, или файл пака): правки здания ложатся поверх него, файл один
           * (находка ведущей 04.12, 6: прежде здание молча пропускало такой файл и его правки терялись). Основа сторожа — файл как в игре или в паке.
           */
          const placed = out.get(name) || null;
          if (placed?.dependency) continue;
          /* Подмена сервера: файл с этим именем есть у пака — основа он, а не файл игры. */
          const bytes = list.has(name)
            ? await read(list.get(name)).catch(() => null)
            : await gameIndex.read(address).catch(() => null);
          if (!bytes) throw refuse("noFile", name, job.label);
          if (!isResource(bytes)) throw refuse("notResource", name, job.label);
          if (bytes.length > SERVER_INTERIORS_MAX_FILE_BYTES)
            throw refuse(
              "tooBigFile",
              name,
              job.label,
              megabytes(bytes.length),
            );
          /*
           * Файл уже поставлен проходом пака или штатным: правки здания, что тот проход уже положил (листы здания pack+game скопированы в общий
           * проход — та же правка по ссылке; штатный — только в файлах из её `files`), второй раз не кладутся: цвет, оттенок и узор не идемпотентны,
           * в игре лист был бы тяжелее превью, а счёт — двойным (обзор 04.12, находка 1).
           */
          const fresh = placed
            ? new Map(
                [...plan.sheetEdits].filter(
                  ([sheet, edit]) =>
                    !(
                      sheetEdits.get(sheet) === edit &&
                      (!placed.game ||
                        (edit.files || []).some(
                          (file) => String(file).toLowerCase() === name,
                        ))
                    ),
                ),
              )
            : plan.sheetEdits;
          const filePicker =
            fresh === plan.sheetEdits
              ? extPicker
              : guardedSheetPicker(fresh, {
                  lift: false,
                  notes: extNotes,
                  alphaOf: tools.alphaOf,
                });
          const filePixels =
            fresh === plan.sheetEdits
              ? extPixels
              : [...fresh.values()].some(paintsPixels);
          let current = placed ? placed.bytes : bytes;
          let painted = 0;
          let shined = 0;
          const levels = plan.modelGloss.get(name);
          if (MODEL.test(name) && levels?.size) {
            const lit = tools.shine(current, levels);
            current = lit.bytes;
            shined = lit.shined;
            for (const sheet of lit.sheets ??
              (lit.shined ? [...levels.keys()] : []))
              shinedOutside.add(sheet);
          }
          if (filePixels && BAKED.test(name)) {
            const baked = await tools.bake(
              current,
              name,
              filePicker,
              extOptions,
            );
            noteBaked(baked);
            if (baked.textures.length) {
              current = baked.bytes;
              painted = baked.textures.length;
            }
          }
          if (!painted && !shined) continue;
          const guarded = await guardModel({
            tools,
            active: guardOn,
            name,
            base: bytes,
            current,
            painted,
            shined,
            label: job.label,
            unexpressed: report.unexpressed,
            replay: async () => {
              if (!filePixels || !BAKED.test(name)) return null;
              const again = await tools.bake(
                placed ? placed.bytes : bytes,
                name,
                filePicker,
                extOptions,
              );
              return again.textures.length
                ? { bytes: again.bytes, painted: again.textures.length }
                : null;
            },
          });
          if (!guarded) continue;
          out.set(name, {
            bytes: guarded.current,
            painted: (placed?.painted || 0) + guarded.painted,
            shined: (placed?.shined || 0) + guarded.shined,
            ...(placed?.lit ? { lit: placed.lit } : {}),
            game: placed ? Boolean(placed.game) : !list.has(name),
          });
          report.exterior += 1;
          exteriorFiles += 1;
        }
        noteSheets(report, job.label, extNotes);
        /*
         * Дальние виды здания (LOD, SLOD). HD-файлы фасада (`+hi`, `+hidr`, словари и модели) игра показывает вблизи, а дальше 150–300 м — родителей в других файлах
         * игры (`ch3_12_lod.ytd`, `…_slod*`): их красит общая система дальней прорисовки (`recolor-lod.js`, `exterior-lod.js`) по описи здания — тот же цвет листа
         * HD «до → после» на дальних листах. У здания без описи, а также если дальних файлов не вышло, издалека оно остаётся штатным — окно говорит об этом
         * до «Установить» (разбор 09.12.2026, казино GTA 5 RP).
         */
        let farFiles = 0;
        if (exteriorFiles) {
          const far = await tools
            .exteriorLod({
              key: exteriorPlace.key,
              parts,
              plan,
              built: [...out]
                .filter(([, item]) => item.game)
                .map(([name, item]) => ({ name, bytes: item.bytes })),
              index: gameIndex,
            })
            .catch(() => null);
          for (const file of far?.files || []) {
            const name = String(file.name).toLowerCase();
            /* Файл уже лёг проходом выше (HD-копия под этим именем): он правится по листам здания, дальний вид поверх не кладётся. */
            if (out.has(name)) continue;
            out.set(name, {
              bytes: file.bytes,
              painted: 0,
              shined: 0,
              game: true,
              far: true,
            });
            farFiles += 1;
          }
          report.farFiles = farFiles;
        }
        if (exteriorFiles && !farFiles)
          report.unexpressed.push({
            kind: "exteriorFar",
            interior: job.label,
          });
        /* То же для листов здания снаружи: упавшее запекание, не лёгшее нигде, — словами. */
        for (const sheet of [...failedSheets].sort())
          if (
            !bakedSheets.has(sheet) &&
            paintsPixels(plan.sheetEdits.get(sheet) || {}) &&
            !report.skipped.some(
              (item) => item.kind === "sheetSkipped" && item.name === sheet,
            )
          )
            report.skipped.push(
              skipRecord("sheetSkipped", `лист ${sheet}`, [sheet], sheet),
            );
        /* Блеск листов здания снаружи, что не лёг ни в одну модель, — тоже в отчёт. */
        const askedOutside = new Set(
          [...plan.modelGloss.values()].flatMap((levels) => [...levels.keys()]),
        );
        for (const sheet of [...askedOutside].sort())
          if (!shinedOutside.has(sheet))
            report.skipped.push(
              skipRecord("glossModelKind", `лист ${sheet}`, [], sheet),
            );
      }

      /* ---- Свои новые объекты интерьера: модели под своими именами и дописанные сущности (`place-models.js`) ---- */
      await addInteriorObjects({
        job,
        unit,
        list,
        read,
        out,
        report,
        compile: compileHost,
        work: path.join(temporary, "work", unit.id, "models"),
        images,
        game,
        typeEntries,
        readTypes: tools.readTypes,
      });

      if (ytypBlockedTotal() > 0)
        report.unexpressed.push({
          kind: "ytypOff",
          interior: job.label,
          hidden: ytypBlocked.hidden,
          additions: ytypBlocked.additions,
          ...(ytypBlocked.items ? { items: ytypBlocked.items } : {}),
        });
      if (!out.size && !sharedInto && ytypBlockedTotal() > 0)
        throw refuse("ytypOff", job.label);
      /*
       * Правки интерьера не коснулись ни одного файла: он остаётся в сводке со своими строками причин, а соседние интерьеры ставятся.
       * Если так у всех — отказ ниже, после цикла, и причины едут в нём (обзор 04.12, находка 2).
       */
      if (!out.size && !sharedInto) {
        report.unchanged = true;
        summary.push(report);
        continue;
      }

      /*
       * Зависимости: общие библиотеки пропсов из соседних папок проекта, что нужны интерьеру (`unit.internal.shared`), едут в его контейнер
       * как есть — по той же логике, что у «Интерьеров проектов»: имя в игре одно, его кладёт тот, кто требует первым (повтор у второго
       * интерьера с теми же байтами пропускается ниже). Файл, чьё имя принадлежит самой игре, не едет и называется в отчёте.
       */
      const sharedNames = new Set(
        unit.internal.shared.map((file) => baseOf(file).toLowerCase()),
      );
      for (const [name, at] of list) {
        if (!sharedNames.has(name) || out.has(name) || !SHEETS.test(name))
          continue;
        if (game.hasName(name)) {
          report.skipped.push(skipRecord("gameFile", name));
          continue;
        }
        const bytes = await read(at).catch(() => null);
        if (!bytes) throw refuse("noFile", name, job.label);
        if (!isResource(bytes)) throw refuse("notResource", name, job.label);
        out.set(name, { bytes, painted: 0, shined: 0, dependency: true });
        report.dependencies += 1;
      }

      const files = [];
      const farItems = [];
      for (const [name, item] of [...out].sort(([a], [b]) =>
        a < b ? -1 : a > b ? 1 : 0,
      )) {
        if (item.far) {
          farItems.push([name, item]);
          continue;
        }
        if (!isServerInteriorFileName(name))
          throw refuse("inGame", name, job.label);
        /*
         * Файл самого сервера с именем файла игры — подмена сервером штатного файла (ytyp штатного интерьера, модель): так и ставится,
         * основа — файл сервера; имя называется в отчёте. Здание из игры (item.game) и так носит имя игры.
         */
        if (!item.game && game.hasName(name)) report.overridesGame.push(name);
        if (item.bytes.length > SERVER_INTERIORS_MAX_FILE_BYTES)
          throw refuse(
            "tooBigFile",
            name,
            job.label,
            megabytes(item.bytes.length),
          );
        const digest = sha256(item.bytes);
        const owner = claimed.get(name);
        if (owner) {
          if (owner.sha256 !== digest)
            throw refuse("clash", name, owner.label, job.label);
          continue;
        }
        claimed.set(name, { sha256: digest, label: job.label });
        total += item.bytes.length;
        if (total > SERVER_INTERIORS_MAX_TOTAL_BYTES)
          throw refuse(
            "tooBigAll",
            megabytes(total),
            megabytes(SERVER_INTERIORS_MAX_TOTAL_BYTES),
          );
        fileCount += 1;
        if (fileCount > SERVER_INTERIORS_MAX_FILES)
          throw refuse("tooManyFiles", fileCount, SERVER_INTERIORS_MAX_FILES);
        if (!dryRun)
          await writePackageFiles([
            {
              target: path.join(temporary, "payload", unit.id, name),
              bytes: item.bytes,
              sha256: digest,
            },
          ]);
        const entry = { name, size: item.bytes.length, sha256: digest };
        files.push(entry);
        /* Хозяин файла игры штатного прохода (находка 5): следующий интерьер с листами этого файла переписывает его здесь, а не кладёт свой. */
        const share = item.stock ? stockPlaced.get(name) : null;
        if (share && !share.owner) {
          const owner = report;
          const target = path.join(temporary, "payload", unit.id, name);
          share.owner = { label: job.label };
          /* Файл после штатного прохода менял ещё кто-то (блеск, «Снаружи»): со сводом листов его не пересобрать. */
          share.locked = item.bytes !== share.bytes;
          share.replace = async (bytes) => {
            if (bytes.length > SERVER_INTERIORS_MAX_FILE_BYTES)
              throw refuse(
                "tooBigFile",
                name,
                owner.label,
                megabytes(bytes.length),
              );
            const next = sha256(bytes);
            total += bytes.length - entry.size;
            owner.bytes += bytes.length - entry.size;
            if (total > SERVER_INTERIORS_MAX_TOTAL_BYTES)
              throw refuse(
                "tooBigAll",
                megabytes(total),
                megabytes(SERVER_INTERIORS_MAX_TOTAL_BYTES),
              );
            if (!dryRun)
              await writePackageFiles([{ target, bytes, sha256: next }]);
            entry.size = bytes.length;
            entry.sha256 = next;
            claimed.set(name, { sha256: next, label: owner.label });
          };
        }
        report.files += 1;
        report.bytes += item.bytes.length;
        report.sheets += item.painted;
        report.shined += item.shined;
        report.lights += item.lit || 0;
        report.lightModels += item.lit ? 1 : 0;
      }
      report.sharedSheets = [...new Set(report.sharedSheets)].sort();
      if (files.length) units.push({ id: unit.id, files });
      if (farItems.length)
        farGroups.push({ job, unit, report, files, items: farItems });
      summary.push(report);
    }

    /*
     * Дальние виды (09.12.2026, правило глобальной обновы: «вчера ставилось — завтра не отказ»). Контейнер интерьера целиком идёт в `update/update.rpf`
     * (носителей и полос у интерьеров нет), и место проверяется ОДИН раз на всю сборку (`assertRoom` ниже: не влезло — отказ всей установки). Дальние файлы —
     * добавка к HD-копиям здания, которой раньше не было, поэтому HD-копии, влезавшие вчера, не должны потеряться из-за неё: дальние файлы здания
     * (одна группа на здание) кладутся после всех HD-файлов и только если вся группа влезает в предел размера набора, число файлов и место в архиве. Не влезла
     * или не вышло (имя не пройдёт доверие, чужой файл с тем же именем) — здание ставится без неё, как раньше: пометка `exteriorFar` остаётся, и одна строка
     * идёт в журнал приложения. Отказом дальние файлы не бывают никогда.
     */
    const farLeft = [];
    for (const group of farGroups) {
      const { job, unit, report, files, items } = group;
      let usable = true;
      const fresh = [];
      for (const [name, item] of items) {
        const digest = sha256(item.bytes);
        const owner = claimed.get(name);
        if (
          !isServerInteriorFileName(name) ||
          item.bytes.length > SERVER_INTERIORS_MAX_FILE_BYTES ||
          (owner && owner.sha256 !== digest)
        ) {
          usable = false;
          break;
        }
        if (!owner) fresh.push({ name, item, digest });
      }
      const wanted = fresh.reduce(
        (sum, file) => sum + file.item.bytes.length,
        0,
      );
      const room = usable ? roomFor(total + wanted) : null;
      const fits =
        usable &&
        total + wanted <= SERVER_INTERIORS_MAX_TOTAL_BYTES &&
        fileCount + fresh.length <= SERVER_INTERIORS_MAX_FILES &&
        (!room || room.fits);
      if (!fits) {
        report.farFiles = 0;
        report.unexpressed.push({ kind: "exteriorFar", interior: job.label });
        farLeft.push({
          label: job.label,
          megabytes: megabytes(total + wanted),
          free: room ? Math.floor(room.freeBytes / MB) : null,
          reason: usable ? "room" : "file",
        });
        continue;
      }
      for (const { name, item, digest } of fresh) {
        claimed.set(name, { sha256: digest, label: job.label });
        total += item.bytes.length;
        fileCount += 1;
        if (!dryRun)
          await writePackageFiles([
            {
              target: path.join(temporary, "payload", unit.id, name),
              bytes: item.bytes,
              sha256: digest,
            },
          ]);
        files.push({ name, size: item.bytes.length, sha256: digest });
        report.files += 1;
        report.bytes += item.bytes.length;
      }
      report.farFiles = fresh.length;
      if (files.length && !units.some((item) => item.id === unit.id))
        units.push({ id: unit.id, files });
    }
    if (farLeft.length)
      try {
        await tools.log?.({
          level: "warn",
          source: "install",
          message: `Интерьеры серверов: дальние виды здания не влезли в update.rpf и поставлены без них, издалека здание останется штатным (${farLeft
            .map(
              (item) =>
                `${item.label}: ${item.reason === "room" ? `нужно ${item.megabytes} МБ с дальними видами, свободно ${item.free ?? "?"} МБ` : "файл дальнего вида не принят"}`,
            )
            .join("; ")}).`,
        });
      } catch {
        /* журнал не получился — установка от этого не страдает */
      }
    if (!units.length) {
      const unchanged = summary.filter((item) => item.unchanged);
      if (unchanged.length)
        throw Object.assign(
          refuse(
            "nothingChanged",
            unchanged.map((item) => item.label).join(", "),
          ),
          {
            skipped: summary.flatMap((item) =>
              item.skipped.map((skip) => ({ interior: item.label, ...skip })),
            ),
            unexpressed: summary.flatMap((item) => item.unexpressed),
          },
        );
      throw refuse("nothing");
    }

    await assertRoom(total);
    const manifest = buildServerInteriorsManifest(units);
    if (!isLocalServerInteriorsManifest(manifest, "Legacy"))
      throw refuse("trust");
    const summaryOut = {
      interiors: summary,
      interiorCount: summary.length,
      bytes: total,
      painted: summary.reduce((sum, item) => sum + item.sheets, 0),
      shined: summary.reduce((sum, item) => sum + item.shined, 0),
      lights: summary.reduce((sum, item) => sum + item.lights, 0),
      lightModels: summary.reduce((sum, item) => sum + item.lightModels, 0),
      hidden: summary.reduce((sum, item) => sum + item.hidden, 0),
      additions: summary.reduce((sum, item) => sum + item.additions, 0),
      objects: summary.reduce(
        (sum, item) => sum + (item.objects?.count || 0),
        0,
      ),
      gameObjects: summary.reduce(
        (sum, item) => sum + (item.gameObjects?.count || 0),
        0,
      ),
      items: summary.reduce((sum, item) => sum + (item.items?.count || 0), 0),
      dependencies: summary.reduce((sum, item) => sum + item.dependencies, 0),
      exterior: summary.reduce((sum, item) => sum + item.exterior, 0),
      overridesGame: summary.flatMap((item) => item.overridesGame),
      unexpressed: summary.flatMap((item) => item.unexpressed),
      skipped: summary.flatMap((item) =>
        item.skipped.map((skip) => ({ interior: item.label, ...skip })),
      ),
    };
    if (dryRun) {
      await fs.rm(temporary, { recursive: true, force: true }).catch(() => {});
      return {
        setId: "serverinteriors",
        dryRun: true,
        manifest,
        packageRoot: null,
        project,
        payloadFiles: manifest.files.map((file) => ({
          name: file.source.slice("payload/".length),
          sha256: file.sha256,
        })),
        summary: summaryOut,
      };
    }
    await fs
      .rm(path.join(temporary, "work"), { recursive: true, force: true })
      .catch(() => {});
    const packageRoot = path.join(
      directory,
      "packages",
      manifest.serverInteriors.sourceDigest.slice(
        "sha256:".length,
        "sha256:".length + 16,
      ),
    );
    await fs.rm(packageRoot, { recursive: true, force: true });
    await fs.rename(temporary, packageRoot);
    await pruneOldPackages(path.dirname(packageRoot), packageRoot);
    return {
      setId: "serverinteriors",
      /*
       * Человеческое имя набора в записи установки (`origin.title` и `origin.item`): окно падений называет виновника не голым номером. Слова русские, из
       * реестра — окно переводит их своим словарём в месте отрисовки (`tr(title)`, `tr(item)`): «Интерьеры серверов» + «Казино Majestic (новое)».
       */
      origin: {
        source: "workshop",
        title: "Интерьеры серверов",
        item: summary
          .map((item) => item.label)
          .join(", ")
          .slice(0, 120),
      },
      manifest,
      packageRoot,
      project,
      payloadFiles: manifest.files.map((file) => ({
        name: file.source.slice("payload/".length),
        sha256: file.sha256,
      })),
      summary: summaryOut,
    };
  } catch (error) {
    await fs.rm(temporary, { recursive: true, force: true }).catch(() => {});
    throw error;
  } finally {
    for (const reader of readers.values())
      await (await reader)?.close?.().catch(() => {});
    if (exteriorIndex) await (await exteriorIndex)?.close?.().catch(() => {});
    if (stockItems) await (await stockItems.catch(() => null))?.close?.().catch(() => {});
  }
}
