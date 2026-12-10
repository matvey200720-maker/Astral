/*
 * «Интерьеры серверов»: отчёт установки — что поставлено и что нет, по интерьерам. Что ставить нельзя, решает установка; окно только показывает её ответ:
 * итог «Установить» (`interiors[]` с `skipped` и `unexpressed`) или сухой план (числа по интерьерам, списки общие). Не поставленное группируется по причине:
 * по коду `kind`, без него — по фразе `why`; тексты причин — договор `report.js` (перевод — словарь установки). Помещение называется именем из реестра:
 * номера вещей работы человеку ничего не говорят. Здесь же — последний отчёт окна и подписка на него. Фразы переводятся в месте отрисовки.
 */

import { SERVER_INTERIORS_SKIP_TEXT } from "@modovik/climb-contract/recolor/server-interiors/report";
import { interiorByKey } from "./server-interiors-shelf-data.js";

/* Фраза по шаблону договора: части между вставками `{n}` идут по порядку, крайние — от начала и до конца. */
function fitsTemplate(template, text) {
  const parts = template.split(/\{\d+\}/);
  if (parts.length === 1) return template === text;
  if (!text.startsWith(parts[0]) || !text.endsWith(parts.at(-1))) return false;
  let from = 0;
  return parts.every((part) => {
    const at = text.indexOf(part, from);
    from = at + part.length;
    return at >= 0;
  });
}

/*
 * Причины пропусков — фразы договора (`SERVER_INTERIORS_SKIP_TEXT`), отброшенное — пометки установки (ниже). Своё — только запас на незнакомый код
 * и «встала в комнату «{0}»…»: вставки там — имена комнат из файла типов, людям они ничего не говорят.
 */
export const INSTALL_REASONS = Object.freeze({
  extraRoom: "добавленная вещь встала не в то помещение",
  unknown: "причина не названа",
});

/** Пометки установки о своих объектах — те же строки, что `INTERIOR_MODELS_NOTES` главного процесса (перевод — словарь объектов; сверяет тест). */
export const MODELS_NOTE_TEXT = Object.freeze({
  modelsOff:
    "Свои объекты интерьера «{0}» сейчас не ставятся: на Majestic они идут только в Astral Alpha (или выключены аварийным выключателем) — объекты не записаны.",
  modelsOutside:
    "Снаружи свои объекты пока не ставятся: объектов снаружи у интерьера «{0}» — {1}, они остались в работе, но в игру не поехали.",
  modelsSkipped:
    "Объект «{0}» интерьера «{1}» не записан: у его помещения нет места в сцене.",
});

/**
 * Пометки установки о моделях, правках типов и листах — те же строки, что `SERVER_INTERIORS_NOTES` главного процесса (перевод — словарь установки;
 * сверяет тест). Ими же говорит уведомление после «Установить».
 */
export const INSTALL_NOTE_TEXT = Object.freeze({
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

/** Что установлено, но не так, как задано: не отказ, а поправка — в счёт «не поставлено» не идёт. */
export const ADJUSTED_KINDS = new Set([
  "liftedColour",
  "stockFileShared",
  "exteriorFar",
]);

/** Пометки, что называют только интерьер (без листа и модели): в строке одна вставка — название интерьера. */
export const TITLE_NOTE_KINDS = new Set([
  "ytypOff",
  "additionsShownOnly",
  "exteriorFar",
]);

/** Показано только в окне (на сервере ставит скрипт): не отказ и не поправка — своя строка, в счёты не идёт. */
export const SHOWN_ONLY_KINDS = new Set(["additionsShownOnly"]);

/** Русская фраза причины группы (перевод — в месте отрисовки); `why` — фраза установки у незнакомого кода. */
export const reasonOf = ({ kind, why }) =>
  INSTALL_REASONS[kind] ||
  SERVER_INTERIORS_SKIP_TEXT[kind] ||
  why ||
  INSTALL_REASONS.unknown;

/* Какие причины называются именами (листы, файлы, модели), а не помещениями. */
const NAMED = new Set([
  "noPartSheet",
  "sharedSheet",
  "glossModelKind",
  "gameFile",
  "stockFileShared",
  "extraRoom",
  "modelGuard",
  "shineGuard",
]);

export function skipKindOf(item) {
  if (item?.kind) return String(item.kind);
  /* Запись без кода (старый ответ): код по фразе, тексты — договор установки и окна. */
  const why = String(item?.why || "");
  const found = Object.entries(SERVER_INTERIORS_SKIP_TEXT).find(
    ([, template]) => fitsTemplate(template, why),
  );
  return found ? found[0] : "other";
}

const ENTITY_KEY = /^(?:([0-9a-f]{8}):)?\d{1,5}$/i;

/* Помещение по ключу вещи работы: `<номер>` — первое помещение интерьера (его хеш в номере `p<хеш>`), `<помещение>:<номер>` — названное. */
function roomOfKey(entity, firstRoom) {
  const match = ENTITY_KEY.exec(String(entity || ""));
  if (!match) return null;
  return (match[1] || firstRoom || "").toLowerCase() || null;
}

const nameOf = (entity) => String(entity || "").replace(/^лист /, "");

const baseName = (file) => String(file || "").replace(/\.[a-z0-9]+$/i, "");

function groupsOf(report, interior) {
  const groups = new Map();
  /* Фраза договора со вставками (лист, предел) — своя строка на каждый набор вставок. */
  const take = (kind, why = "", args = []) => {
    const filled =
      !INSTALL_REASONS[kind] &&
      /\{\d+\}/.test(SERVER_INTERIORS_SKIP_TEXT[kind]);
    const key =
      kind === "other"
        ? `other:${why}`
        : filled
          ? `${kind}:${JSON.stringify(args)}`
          : kind;
    if (!groups.has(key))
      groups.set(key, {
        key,
        kind,
        why,
        args: filled ? args : [],
        count: 0,
        rooms: [],
        names: [],
      });
    return groups.get(key);
  };
  const add = (list, value) => {
    if (value && !list.includes(value)) list.push(value);
  };
  /* Первое помещение интерьера — из номера `p<хеш>`; в сухом плане номера нет, он есть в реестре. */
  const firstRoom = String(report?.id || interior?.interiorId || "").replace(
    /^p/i,
    "",
  );

  for (const item of report?.skipped || []) {
    const kind = skipKindOf(item);
    const group = take(
      kind,
      String(item.why || ""),
      Array.isArray(item.args) ? item.args : [],
    );
    group.count += 1;
    /* У облика вещи `entity` с припиской «· лист …», ключ вещи — в `name`. */
    const room =
      roomOfKey(item.entity, firstRoom) || roomOfKey(item.name, firstRoom);
    if (room) add(group.rooms, interior?.roomNames?.[room]);
    else if (
      (NAMED.has(kind) || kind === "other") &&
      !/^снаружи /.test(item.entity)
    )
      add(group.names, item.name || nameOf(item.entity));
  }

  for (const item of report?.unexpressed || []) {
    if (item?.kind === "ytypOff") {
      /* Правки типов Majestic: спрятанные вещи и слой добавок одной пометкой, числом — всё отброшенное. */
      take("ytypOff").count +=
        (Number(item.hidden) || 0) +
        (Number(item.additions) || 0) +
        (Number(item.items) || 0);
      continue;
    }
    if (!item?.kind) continue;
    const kind = String(item.kind);
    const group = take(kind);
    /* Ответ называет число сам (объекты не включены или снаружи) — берём его. */
    if (Number(item.count) > 0) {
      group.count += Number(item.count);
      continue;
    }
    /* Лист называется как есть, модель — без расширения файла. */
    const name = /Guard$/.test(kind)
      ? baseName(item.name)
      : String(item.name || "");
    if (name && group.names.includes(name)) continue;
    add(group.names, name);
    group.count += 1;
  }
  return [...groups.values()];
}

/* Ответ без разбивки по интерьерам: общие списки, интерьер — по его имени. */
function looseReports(result) {
  const byLabel = new Map();
  const of = (label) => {
    const name = String(label || "");
    if (!byLabel.has(name))
      byLabel.set(name, {
        key: name,
        label: name,
        skipped: [],
        unexpressed: [],
      });
    return byLabel.get(name);
  };
  for (const item of result?.skipped || [])
    of(item.interior).skipped.push(item);
  for (const item of result?.unexpressed || [])
    of(item.interior).unexpressed.push(item);
  return [...byLabel.values()];
}

const hasLists = (item) =>
  Array.isArray(item.skipped) || Array.isArray(item.unexpressed);

/* Интерьеры ответа с их списками. Сухой план называет пропуски общими списками с названием интерьера — раздаются по названию (`A / B` — оба). */
function reportsOf(result) {
  const interiors = Array.isArray(result?.interiors) ? result.interiors : [];
  if (!interiors.length) return looseReports(result);
  if (interiors.some(hasLists)) return interiors;
  const loose = new Map(looseReports(result).map((item) => [item.label, item]));
  const named = interiors.map((report) => {
    const labels = new Set([
      String(report.label || ""),
      ...String(report.label || "").split(" / "),
    ]);
    const mine = [...labels].map((label) => loose.get(label)).filter(Boolean);
    for (const item of mine) loose.delete(item.label);
    return {
      ...report,
      skipped: mine.flatMap((item) => item.skipped),
      unexpressed: mine.flatMap((item) => item.unexpressed),
    };
  });
  return [...named, ...loose.values()];
}

const COUNTS = ["sheets", "shined", "hidden", "additions", "exterior"];

/* Правка листа, что меняет пиксели: цвет, тон, картинка, отделка, эффект или «убрать»; один блеск — строка «Изменён блеск». */
const paintsSheet = (edit) =>
  Boolean(
    edit &&
    (edit.colour !== undefined ||
      edit.tone !== undefined ||
      edit.picture ||
      edit.finish ||
      edit.effect ||
      edit.hidden === true),
  );
const glossesSheet = (edit) => edit?.gloss !== undefined;
/* Причины, после которых лист остался как был, и после которых не лёг его блеск. */
const SHEET_LEFT = new Set([
  "overlaySheet",
  "glowBlack",
  "sheetSkipped",
  "noPartSheet",
  "sharedSheet",
  "stockSheetShared",
  "stockSheetLost",
  "stockSheetFile",
  "stockSheetBig",
  "stockSheetGuard",
  "stockSheetMissing",
  "sheetOrphan",
]);
const GLOSS_LEFT = new Set(["glossModelKind", "noPartSheet"]);
const packOf = (key) =>
  String(key || "")
    .split(":")
    .slice(0, 2)
    .join(":");

/*
 * Сколько листов человек правил и правка легла. Установка считает файлы, куда лёг лист (один лист бывает в нескольких словарях и вшит в модели),
 * поэтому имена берутся из работы: листы помещения и здания и листы «только этой вещи» (`wanted` — какая правка считается), плюс названные ответом
 * (`extra`); причины `left` лист из счёта убирают. Части одного пака ставятся одной строкой отчёта — считаются вместе. Работы нет — `null`.
 */
const interiorsOf = (work, report) => {
  const pack = packOf(report?.key);
  return Object.entries(work?.interiors || {})
    .filter(([key]) => pack && packOf(key) === pack)
    .map(([, value]) => value);
};
function editedSheetCount(mine, report, { wanted, left, extra = [] }) {
  if (!mine.length) return null;
  const names = new Set();
  const low = (name) => String(name || "").toLowerCase();
  const take = (sheets) => {
    for (const [name, edit] of Object.entries(sheets || {}))
      if (wanted(edit)) names.add(low(name));
  };
  for (const interior of mine) {
    take(interior.sheets);
    take(interior.exterior?.sheets);
    for (const entity of Object.values(interior.entities || {}))
      take(entity?.own);
  }
  for (const name of extra) names.add(low(name));
  for (const item of [...(report.skipped || []), ...(report.unexpressed || [])])
    if (left.has(item?.kind)) names.delete(low(item.name));
  return names.size;
}

/* Свои объекты ответ называет описанием (`{ count, files, placed }`), остальное — числом. */
const countsOf = (report, work) => {
  const counts = Object.fromEntries([
    ...COUNTS.map((name) => [name, Number(report[name]) || 0]),
    ["objects", Number(report.objects?.count) || 0],
  ]);
  /* Листов не больше, чем файлов: не лёгший нигде лист в счёт не идёт. */
  const mine = interiorsOf(work, report);
  const atMost = (name, edited) => {
    if (edited !== null) counts[name] = Math.min(edited, counts[name]);
  };
  atMost(
    "sheets",
    editedSheetCount(mine, report, {
      wanted: paintsSheet,
      left: SHEET_LEFT,
      extra: report.sharedSheets || [],
    }),
  );
  /* Блеск вещи целиком (старые работы) листов не называет — тогда остаётся число установки. */
  const wholeGloss = mine.some((interior) =>
    Object.values(interior.entities || {}).some(glossesSheet),
  );
  if (!wholeGloss)
    atMost(
      "shined",
      editedSheetCount(mine, report, {
        wanted: glossesSheet,
        left: GLOSS_LEFT,
      }),
    );
  return counts;
};

/**
 * Отчёт по ответу установки или сухого плана: `[{ key, title, counts, groups }]`; ответ без интерьеров и без списков — пустой список.
 * `work` — работа, что пошла в «Установить»: по ней считаются перекрашенные листы и листы с новым блеском (без неё — числа из ответа).
 */
export function buildInstallReport(result, { work = null } = {}) {
  return reportsOf(result).map((report) => ({
    key: report.key,
    title: report.label || "",
    counts: countsOf(report, work),
    groups: groupsOf(report, interiorByKey(report.key)),
  }));
}

const totalOf = (report, wanted) =>
  (report || []).reduce(
    (sum, entry) =>
      sum +
      entry.groups.reduce(
        (total, group) =>
          !SHOWN_ONLY_KINDS.has(group.kind) &&
          ADJUSTED_KINDS.has(group.kind) === wanted
            ? total + group.count
            : total,
        0,
      ),
    0,
  );

/** Сколько всего не поставлено (вещи, модели, листы, части). */
export const notInstalledTotal = (report) => totalOf(report, false);

/** Сколько поставлено с поправкой. */
export const adjustedTotal = (report) => totalOf(report, true);

/** Сколько вещей показано только в окне (их на сервере ставит скрипт). */
export const shownOnlyTotal = (report) =>
  (report || [])
    .flatMap((entry) => entry.groups)
    .filter((group) => SHOWN_ONLY_KINDS.has(group.kind))
    .reduce((total, group) => total + group.count, 0);

/* Последний отчёт этого окна: его открывают снова, пока редактор открыт. */
let last = null;
let serial = 0;
const listeners = new Set();

export function rememberInstallReport(result, options) {
  const report = buildInstallReport(result, options);
  serial += 1;
  last = report.length ? { serial, report } : null;
  for (const listener of listeners) listener();
}

export function forgetInstallReport() {
  last = null;
  for (const listener of listeners) listener();
}

export const currentInstallReport = () => last;

export function subscribeInstallReport(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
