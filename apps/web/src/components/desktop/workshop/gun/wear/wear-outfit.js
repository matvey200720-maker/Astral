/*
 * Комплект мастерской одежды (ТЗ 29.10.2026-d, голос владельца): человек собирает образ из вещей по слотам — шапка, верх, низ,
 * обувь, — каждую правит (цвет, кисть, наклейки). Правки каждого слота лежат в его черновике (`CLOTHING_DRAFTS_KEY`), поэтому
 * переключение слота их не сбрасывает; комплект — это черновики слотов, в которых что-то правили. «Применить» на комплекте
 * открывает окно со всеми изменёнными вещами (`WearOutfitDialog.jsx`), по строке на вещь: «?» → выбранная вещь GTA → наша заменёнка.
 *
 * Здесь — чистая часть без React и без сцены: какие вещи комплекта изменены, строки окна, память кадров вещей и расцветок.
 */

import { createGunProject, projectIsEmpty } from "@modovik/gun-studio";
import { variantGender } from "@modovik/clothing/gender";
import { CLOTHING_DRAFTS_KEY, draftOwner, draftSlot, readGunDraftEntries } from "../../../../../features/workshop/works/gun-draft-store.js";

export { draftOwner, draftSlot };
import { tr } from "../../../../../locales/ui.js";
import { BERD_RIVAL, WEAR_ARC_ORDER } from "./wear-slots.js";
import { activeRowOf, idleRows, rowKey } from "./wear-rows.js";

const PREVIEWS_KEY = "astral.wear.previews.v1";
const COLOURS_KEY = "astral.wear.colours.v1";
const TEXTURES_KEY = "astral.wear.textures.v1";
/* Сколько расцветок вещи игры Desktop перебирает (`MAX_PICKS` в `clothing-models.js`): номер из этого круга. */
export const MAX_TEXTURES = 26;
/* Слоты, которые ставятся не строкой окна: у брони — цвета жилетов, свой выбор в «Применить» своей категории. Части тела окно спрашивает отдельно (`TattooPaintParts`), по части на строку. */
const SEPARATE = Object.freeze({
  armor: "бронежилет ставится из категории «Бронежилеты»: там выбирают цвета жилетов",
});

/** Черновик без единой правки (или битый) — не «изменённое». */
export function untouched(project) {
  try {
    return projectIsEmpty(project);
  } catch {
    return true;
  }
}

/** Что за вещь по её id в «Моделях»: вещь игры `game:<слот>-<номер>`, вещь каталога `catalog:<id>` или что-то своё. */
export function modelOfId(value) {
  const id = String(value || "");
  const game = /^game:([a-z-]+)-(\d+)$/.exec(id);
  if (game) return { source: "game", variant: Number(game[2]) };
  if (id.startsWith("catalog:")) return { source: "catalog", itemId: id.slice("catalog:".length) };
  return { source: id.split(":")[0] || "none" };
}

/** Что за вещь стоит в черновике (по `modelId` проекта). */
export const modelOfProject = (project) => modelOfId(project?.modelId);

const rank = (slot) => {
  const place = WEAR_ARC_ORDER.indexOf(slot);
  return place < 0 ? WEAR_ARC_ORDER.length : place;
};

/**
 * Изменённые вещи комплекта: по слоту — его черновик с правками. `live` — слот, открытый сейчас, с проектом из окна (он новее
 * записанного черновика). Порядок — по телу сверху вниз, как у дуги. Слот без правок в комплект не входит.
 */
export function changedItems({ live = null, gender = "male", storage = globalThis.localStorage } = {}) {
  let drafts = {};
  try {
    drafts = readGunDraftEntries(storage, CLOTHING_DRAFTS_KEY);
  } catch {
    drafts = {};
  }
  const sex = gender === "female" ? "female" : "male";
  const projects = new Map(
    Object.entries(drafts)
      .map(([key, entry]) => [draftOwner(key), entry?.project])
      .filter(([owner]) => owner.gender === sex)
      .map(([owner, project]) => [owner.slot, project]),
  );
  if (live?.slot) projects.set(live.slot, live.project);
  return [...projects]
    .filter(([, project]) => project && !untouched(project))
    .map(([slot, project]) => ({ slot, project, ...modelOfProject(project) }))
    .sort((a, b) => rank(a.slot) - rank(b.slot));
}

/*
 * Что надето на персонажа (ТЗ 30.10.2026): человек выбирает вещь в списке слота — она сразу надета. Надетое помнится по слотам (`слот → id вещи`), отдельно от черновиков:
 * черновик слота хранит правки и последнюю открытую вещь, а надета она или нет, решает только выбор в списке («Снять» убирает).
 */
/* Надетое — по реестру на каждый пол (14.11.2026): мужской — прежний ключ (у не трогавших женского ничего не меняется), женский — свой; комплект и список «одеть» берут реестр пола фигуры. */
const WORN_KEYS = Object.freeze({ male: "astral.wear.worn.v1", female: "astral.wear.worn.f.v1" });
const wornKey = (gender) => WORN_KEYS[gender === "female" ? "female" : "male"];
const WORN_ID = /^(?:game:[a-z-]+-\d+|catalog:.{1,120})$/;

const GAME_NUMBER = /^game:[a-z-]+-(\d+)$/;
/** Вещь игры чужого пола в этом реестре не живёт (страховка для уже испорченных записей, ревью 14.11.2026 п. 2); у вещи каталога пола в id нет — она остаётся. */
export const wornOfGender = (id, gender) => {
  const game = GAME_NUMBER.exec(String(id));
  return !game || variantGender(Number(game[1])) === (gender === "female" ? "female" : "male");
};

/** Надетое на фигуре пола `gender` (по умолчанию мужского): `{ слот: id вещи }`; битые записи и вещи игры чужого пола отброшены. */
export function readWorn(storage = globalThis.localStorage, gender = "male") {
  const all = readJson(storage, wornKey(gender));
  return Object.fromEntries(Object.entries(all).filter(([slot, id]) => /^[a-z-]+$/.test(slot) && typeof id === "string" && WORN_ID.test(id) && wornOfGender(id, gender)));
}

/** Надеть вещь `id` в слот фигуры пола `gender` или (`id` пусто) снять; возвращает новое надетое этого пола. */
export function writeWorn(storage, slot, id, gender = "male") {
  const all = readWorn(storage, gender);
  if (id && WORN_ID.test(String(id))) all[slot] = String(id);
  else delete all[slot];
  writeJson(storage, wornKey(gender), all);
  return all;
}

/**
 * Надеть вещь в слот: запись в реестр пола; соперник слота `berd` (маска ↔ борода) снимается тем же движением. Возвращает надетое после записи и слот снятого соперника (пусто — снимать было нечего).
 * Пустой `id` — снять вещь слота, соперника это не трогает.
 */
export function wearInSlot(storage, slot, id, gender = "male") {
  const rival = BERD_RIVAL[slot];
  const removed = Boolean(rival && id && readWorn(storage, gender)[rival]);
  if (removed) writeWorn(storage, rival, "", gender);
  return { worn: writeWorn(storage, slot, id, gender), rival: removed ? rival : "" };
}

/**
 * Слова слота «Борода» (14.11.2026): у штатной бороды игры модели нет — рисунок на лице, поэтому «Из GTA 5» пусто; бороды каталога — маски с подвидом, и слот открывается по данным, а не по полу
 * фигуры: женских бород в данных пока нет — слова об этом, появятся карточки — плитки встанут сами. `{ game, empty }` — `slotWords` панели слота.
 */
export const beardSlotWords = (gender = "male") => ({
  game: tr("Штатная борода в игре — рисунок на лице, не модель. Бороду из каталога можно поставить вместо любой маски: место выбирается при установке."),
  empty: gender === "female" ? tr("Женских бород пока нет — слот откроется, когда они появятся.") : tr("Бород в каталоге пока нет."),
});

/**
 * Слова слота «Причёска» (14.11.2026): в «Из GTA 5» — штатные причёски основной игры; причёски дополнений красятся палитрой игры, окно красить так пока не умеет, поэтому их нет в списке (иначе они зелёные, как листья).
 * `{ gameNote }` — `slotWords` панели слота: подпись под плитками списка «Из GTA 5».
 */
export const hairSlotWords = () => ({
  gameNote: tr("Здесь штатные причёски игры. Причёски дополнений красятся палитрой игры — они появятся, когда окно научится красить волосы так же."),
});

/** Слова о снятом сопернике: «Маска снята…» / «Борода снята…»; пусто, если никого не сняли. */
export const rivalNotice = (rival) =>
  rival === "masks"
    ? tr("Маска снята: в игре маска и борода — одно место.")
    : rival === "beards"
      ? tr("Борода снята: в игре маска и борода — одно место.")
      : "";

/**
 * Вещи комплекта для окна «Установить комплект»: всё, что надето, — а не только изменённое: заменёнкой может встать и вещь каталога как есть. Проект вещи — из живого слота или его
 * черновика; нет черновика или в нём другая вещь — чистый проект на эту вещь. Тату — только если на теле что-то нарисовано. Порядок — по телу сверху вниз.
 */
export function wornItems({ worn = {}, live = null, gender = "male", storage = globalThis.localStorage, rows = null } = {}) {
  let drafts = {};
  try {
    drafts = readGunDraftEntries(storage, CLOTHING_DRAFTS_KEY);
  } catch {
    drafts = {};
  }
  const projectOf = (slot) => (live?.slot === slot ? live.project : drafts[draftSlot(slot, gender)]?.project);
  const items = Object.entries(worn)
    .filter(([slot]) => slot !== "tattoos")
    .map(([slot, id]) => {
      const project = projectOf(slot);
      return { slot, key: rowKey(slot, activeRowOf(rows, slot)), project: project && String(project.modelId) === id ? project : createGunProject({ modelId: id }), ...modelOfId(id) };
    });
  /* Несколько замен в месте (`wear-rows.js`): невыбранные строки — тоже вещи комплекта, каждая со своими правками и своим ключом строки. */
  for (const row of idleRows(rows)) {
    if (row.slot === "tattoos") continue;
    /* `pick` — своя расцветка строки (номер текстуры вещи игры или буква вещи каталога): у невыбранной замены она своя, не общая студии. */
    /* `idle` — не надетая сейчас: кадр правок места снят с надетой, не с неё (`outfitRows`). */
    items.push({ slot: row.slot, key: row.key, idle: true, project: row.project && String(row.project.modelId) === row.item ? row.project : createGunProject({ modelId: row.item }), ...modelOfId(row.item), ...(row.pick ? { pick: row.pick } : {}) });
  }
  const tattoo = projectOf("tattoos");
  if (tattoo && !untouched(tattoo)) items.push({ slot: "tattoos", project: tattoo, ...modelOfProject(tattoo) });
  return items.sort((a, b) => rank(a.slot) - rank(b.slot));
}

/** Работа с тела, пусть и пустая: живой слот или его черновик. Нет ни того, ни другого — `null`. */
export function tattooDraft({ live = null, gender = "male", storage = globalThis.localStorage } = {}) {
  if (live?.slot === "tattoos") return live.project;
  try {
    return readGunDraftEntries(storage, CLOTHING_DRAFTS_KEY)[draftSlot("tattoos", gender)]?.project || null;
  } catch {
    return null;
  }
}

/** Сколько слоёв покраски у проекта вещи (сумма по деталям). */
export const layersOf = (project) => (project?.materials || []).reduce((sum, material) => sum + (material.layers?.length || 0), 0);

/** Почему вещь комплекта окно не ставит само, или пусто, если ставит. */
export function separateReason(item) {
  if (SEPARATE[item.slot]) return SEPARATE[item.slot];
  if (item.source !== "game" && item.source !== "catalog") return "своя модель в игру не ставится: Astral запекает покраску в текстуру вещи из игры или из каталога";
  return "";
}

/*
 * Строка окна «Применить» на комплекте. `describe(item)` отдаёт то, что знает студия о вещи (название, пол и вид для выбора
 * заменяемой вещи, можно ли её ставить); без неё строка собирается из черновика и названий не знает.
 */
export function outfitRows(items, { describe, previews = {}, title = (slot) => slot } = {}) {
  return items.map((item) => {
    const info = describe?.(item) || {};
    const reason = separateReason(item) || info.reason || "";
    const name = info.name || title(item.slot);
    return {
      slot: item.slot,
      /* Ключ строки (`wear-rows.js`): у места с одной вещью — само место; у второй и дальше замены в месте — `место~id`. Выбор окна, пропуск и черновик — по нему. */
      key: item.key || item.slot,
      /* Своя расцветка невыбранной строки места (`wear-rows.js`): установка ставит вещь в ней, а не в общей расцветке студии. */
      pick: item.pick || null,
      title: title(item.slot),
      project: item.project,
      source: item.source,
      variant: item.variant ?? null,
      itemId: item.itemId || "",
      /* `name` — имя вещи для установки и крой (у вещи игры русское имя Desktop); `shown` — то, что видит человек: название на языке окна (17.11.2026). */
      name,
      shown: info.shown || name,
      layers: layersOf(item.project),
      wear: info.wear || null,
      base: info.base || null,
      names: info.names || [],
      /*
       * Кадр правок места (`previews`) снят с надетой вещи — только её строке. Невыбранная замена того же места — своя картинка (11.12.2026, кадр
       * ведущей к альфе 157: у трёх строк «Обуви» стояли мокасины раскрытой строки вместо своих кед).
       */
      cover: (item.idle ? "" : previews[item.slot]) || info.cover || "",
      game: info.game || null,
      /* Под каким ключом студия пишет запись установки этой вещи (в её расцветке) и какая расцветка вещи каталога выбрана: по ним окно находит, что уже стоит в игре (`installedChoice`). */
      installKey: info.key || "",
      colour: info.colour || "",
      installable: !reason && Boolean(info.installable ?? true),
      reason,
    };
  });
}

/* Пол по папке персонажа в месте установки: `mp_m_…` — мужской, `mp_f_…` — женский; чужая папка — пусто. */
export const folderGender = (folder) => {
  const found = /^mp_([mf])_/i.exec(String(folder || ""));
  return found ? (found[1].toLowerCase() === "f" ? "female" : "male") : "";
};

/* Пакеты записи установки: у записи одна заменёнка или несколько (`modIds`). */
const recordModIds = (record) => (Array.isArray(record?.modIds) && record.modIds.length ? record.modIds : [record?.modId]).filter((modId) => typeof modId === "string" && modId);

/* Места записи, если они годятся для установки: у каждого есть папка персонажа, вид и номер, а пол мест — пол вещи (вещь одного пола на вещь другого не встаёт). Негодная запись — `null`. */
function recordTargets(record, gender) {
  const list = Array.isArray(record?.targets) ? record.targets : [];
  if (!list.length) return null;
  if (!list.every((target) => target && typeof target.folder === "string" && typeof target.component === "string" && target.component && Number.isInteger(target.drawable))) return null;
  if (gender && list.some((target) => folderGender(target.folder) && folderGender(target.folder) !== gender)) return null;
  return list;
}

/**
 * Что уже стоит в игре на этой вещи комплекта (ревью 09.12.2026: окно «Установить комплект» спрашивало «на какую вещь» про каждую вещь, хотя заменёнки стояли с прошлого «Установить»).
 * Запись установки лежит в памяти покраски под ключом вещи (`row.installKey`: вещь игры — с номером расцветки, вещь каталога — по её id); `exact` — запись под этим ключом, `others` — записи
 * той же категории `[{ key, record }]`. Годится запись: с местами установки (`targets`) того же пола, что вещь.
 *  - Та же вещь в той же расцветке — `{ targets, server, replace: [], own, recolour: false }`: её же прежний пакет установка сменяет сама (`own` — он, окно выбора не считает его чужим).
 *  - Вещь игры стоит в другой расцветке (запись под другим номером текстуры): те же места, но `recolour` — расцветка меняется, а прежний пакет нужно заменить (`replace`), иначе место занято.
 *  - Вещь каталога: ключ от расцветки не зависит, её помнит сама запись (`source.colour`, пишется с 09.12.2026); записи старше — расцветка неизвестна, и `recolour` не ставится.
 * Ничего не стоит (или вещь окно само не ставит) — `null`.
 */
export function installedChoice(row, { exact = null, others = [] } = {}) {
  if (!row?.installable) return null;
  const gender = typeof row.wear?.gender === "string" ? row.wear.gender : "";
  const targets = recordTargets(exact, gender);
  if (targets) {
    const source = exact.source || {};
    const recolour = source.kind === "catalog" && typeof source.colour === "string" && source.colour !== String(row.colour || "");
    return { targets, server: typeof exact.server === "string" ? exact.server : "", replace: [], own: recordModIds(exact), recolour, at: String(exact.installedAt || "") };
  }
  if (row.source !== "game" || !Number.isInteger(row.variant)) return null;
  const same = others
    .filter(({ key, record }) => key !== row.installKey && record?.source?.kind === "game" && record.source.slot === row.slot && record.source.variant === row.variant && recordTargets(record, gender))
    .sort((a, b) => String(b.record.installedAt || "").localeCompare(String(a.record.installedAt || "")));
  if (!same.length) return null;
  const { record } = same[0];
  return { targets: recordTargets(record, gender), server: typeof record.server === "string" ? record.server : "", replace: recordModIds(record), own: [], recolour: true, at: String(record.installedAt || "") };
}

/** Строки окна с тем, что уже стоит в игре: `installOf(ключ)` — запись установки вещи, `paintsOf(категория)` — записи установки категории. Нечего подставить — строка как была. */
export function withInstalled(rows, { installOf = () => null, paintsOf = () => [] } = {}) {
  return rows.map((row) => {
    let found = null;
    try {
      found = installedChoice(row, { exact: row.installKey ? installOf(row.installKey) : null, others: row.installKey ? paintsOf(row.slot) : [] });
    } catch {
      found = null;
    }
    return found ? { ...row, installed: found } : row;
  });
}

/*
 * Черновик комплекта (09.12.2026, допы ведущей): что человек выбрал в окне у вещи, которая ещё не стоит в игре, окно помнит. Закрыл окно, перезапустил Astral — выбор на месте, меняется одна вещь,
 * остальные остаются. Ключ — пол и ключ записи установки вещи (`row.installKey`: слот, номер и расцветка вещи игры, у вещи каталога — слот и её id), поэтому другая вещь или другая расцветка в слоте
 * чужого выбора не получает. Запись годится, если у неё есть места того же пола, что вещь (`recordTargets`), как у записи установки.
 */
const OUTFIT_CHOICES_KEY = "astral.wear.outfit-choices.v1";
const OUTFIT_CHOICES_MAX = 120;

/** Ключ черновика вещи (пол + ключ записи установки); у вещи без ключа (окно её не ставит) — пусто. */
export const outfitDraftKey = (row, gender = "male") => {
  if (!row?.installKey) return "";
  const sex = (typeof row.wear?.gender === "string" && row.wear.gender) || gender;
  return `${sex === "female" ? "female" : "male"}:${row.installKey}`;
};

const readOutfitChoices = (storage) => readJson(storage, OUTFIT_CHOICES_KEY);

/** Запомнить выбор окна: `choice` — `{ targets, server, replace }`; `at` — когда выбрано (по нему черновик сверяется с записью установки). Пустой выбор — забыть. Возвращает, записалось ли. */
export function writeOutfitChoice(storage, key, choice, at = new Date().toISOString()) {
  if (!key) return false;
  const all = readOutfitChoices(storage);
  if (choice?.targets?.length) {
    all[key] = { targets: choice.targets, server: typeof choice.server === "string" ? choice.server : "", replace: Array.isArray(choice.replace) ? choice.replace : [], at };
    const extra = Object.entries(all).sort((a, b) => String(b[1]?.at || "").localeCompare(String(a[1]?.at || ""))).slice(OUTFIT_CHOICES_MAX);
    for (const [old] of extra) delete all[old];
  } else delete all[key];
  return writeJson(storage, OUTFIT_CHOICES_KEY, all);
}

/** Строки окна с черновиком: `draftKey` — под чем писать выбор вещи, `draft` — прежний выбор, если он есть и годится. Битая память строку не трогает. */
export function withDrafts(rows, { storage = globalThis.localStorage, gender = "male" } = {}) {
  let all = {};
  try {
    all = readOutfitChoices(storage);
  } catch {
    all = {};
  }
  return rows.map((row) => {
    const draftKey = row.installable ? outfitDraftKey(row, gender) : "";
    if (!draftKey) return row;
    const saved = all[draftKey];
    const targets = recordTargets(saved, (typeof row.wear?.gender === "string" && row.wear.gender) || gender);
    return { ...row, draftKey, ...(targets ? { draft: { targets, server: typeof saved.server === "string" ? saved.server : "", replace: (Array.isArray(saved.replace) ? saved.replace : []).filter((id) => typeof id === "string" && id), at: String(saved.at || "") } } : {}) };
  });
}

/*
 * Выбор окна при открытии, по убыванию: черновик (что человек выбрал и не поставил) → то, что уже стоит в игре (`installed`) → пусто. Запись установки новее черновика (вещь поставили после выбора,
 * в том числе одиночным «Применить») — верх за ней: черновик устарел. Вещь, что стоит в другой расцветке, прежний пакет сменяет и с чужим выбором (`replace` записи ложится к выбору).
 */
export function initialChoices(rows) {
  const choices = {};
  for (const row of rows) {
    if (!row.installable) continue;
    const { draft, installed } = row;
    const fresh = draft?.targets?.length && !(installed?.targets?.length && installed.at && installed.at > draft.at);
    const key = row.key || row.slot;
    if (fresh) choices[key] = { targets: draft.targets, server: draft.server || "", replace: [...new Set([...(draft.replace || []), ...(installed?.recolour ? installed.replace || [] : [])])] };
    else if (installed?.targets?.length) choices[key] = { targets: installed.targets, server: installed.server || "", replace: installed.replace || [] };
  }
  return choices;
}

/** Сколько вещей ждёт выбора, что она заменит: ставимые, не пропущенные и без выбора. */
export function outfitPending(rows, choices = {}, skipped = new Set()) {
  return rows.filter((row) => row.installable && !skipped.has(row.key || row.slot) && !choices[row.key || row.slot]?.targets?.length).length;
}

/** Что ставить: ставимые строки с выбором, не пропущенные; порядок — как в окне. */
export function outfitInstalls(rows, choices = {}, skipped = new Set()) {
  return rows
    .filter((row) => row.installable && !skipped.has(row.key || row.slot) && choices[row.key || row.slot]?.targets?.length)
    .map((row) => ({ row, choice: choices[row.key || row.slot] }));
}

/*
 * Одна и та же наша вещь в одной расцветке в двух строках (две замены разных вещей игры одной вещью): ключ установки у неё один (`row.installKey`), и вторая
 * установка сменила бы первую. Такие строки идут одной установкой со всеми местами обеих (`targets`, без повторов) и общим согласием
 * заменить (`replace`). Порядок — по первой строке.
 */
export function mergeInstalls(installs) {
  const out = [];
  const byKey = new Map();
  for (const entry of installs || []) {
    /* Склеиваются только одинаковые вещи в одной расцветке: у вещи каталога ключ установки — её id без расцветки, а панама синяя
       и панама красная — две разные замены (альфа 154, п. 17). */
    const key = entry.row?.installKey
      ? `${entry.row.installKey}|${entry.row.colour || ""}`
      : "";
    const first = key ? byKey.get(key) : null;
    if (!first) {
      const copy = { row: entry.row, choice: { ...entry.choice, targets: [...(entry.choice?.targets || [])], replace: [...(entry.choice?.replace || [])] } };
      if (key) byKey.set(key, copy);
      out.push(copy);
      continue;
    }
    const seen = new Set(first.choice.targets.map((target) => JSON.stringify(target)));
    for (const target of entry.choice?.targets || []) if (!seen.has(JSON.stringify(target))) first.choice.targets.push(target);
    first.choice.replace = [...new Set([...first.choice.replace, ...(entry.choice?.replace || [])])];
  }
  return out;
}

/* --- Память: кадры вещей и расцветки каталога --- */

const readJson = (storage, key) => {
  try {
    const value = JSON.parse(storage?.getItem(key) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
};
const writeJson = (storage, key, value) => {
  try {
    storage?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

/**
 * Чья вещь на кадре: id вещи и её расцветка (номер текстуры у вещи игры, буква у вещи каталога) — сменили вещь или цвет, кадр прежней в строке комплекта больше не показывается
 * (31.10.2026: надели другой верх — в строке стоял кадр покрашенного прежнего).
 */
export const wearPreviewId = (id, { texture = null, colour = "" } = {}) => `${id}${Number.isInteger(texture) ? `#t${texture}` : ""}${colour ? `#c${colour}` : ""}`;

/**
 * Кадры покрашенных вещей по слотам: `data:`-адрес, снятый, когда слот покидали или нажимали «Применить». Запись `{ id, url }` помнит, чья вещь на кадре: `now` — `слот → wearPreviewId` того, что надето
 * сейчас, и кадр чужой вещи не отдаётся. Прежняя запись просто адресом не знает, чья она, — при `now` она не берётся (из неё и пришёл чужой кадр в строке); без `now` отдаётся как есть.
 */
export const readPreviews = (storage = globalThis.localStorage, now = null, gender = "male") => {
  const all = readJson(storage, PREVIEWS_KEY);
  const sex = gender === "female" ? "female" : "male";
  const out = {};
  for (const [key, entry] of Object.entries(all)) {
    const owner = draftOwner(key);
    if (owner.gender !== sex) continue;
    const slot = owner.slot;
    const url = typeof entry === "string" ? entry : entry?.url;
    if (typeof url !== "string" || !url.startsWith("data:image/")) continue;
    if (now && (typeof entry === "string" || !entry.id || now[slot] !== entry.id)) continue;
    out[slot] = url;
  }
  return out;
};
/** Кадр слота пола `gender` (мужской — под прежним именем слота, женский — `слот.f`, как черновик). */
export function writePreview(storage, slot, url, id = "", gender = "male") {
  const all = readJson(storage, PREVIEWS_KEY);
  slot = draftSlot(slot, gender);
  if (typeof url === "string" && url.startsWith("data:image/")) all[slot] = id ? { id: String(id), url } : url;
  else delete all[slot];
  return writeJson(storage, PREVIEWS_KEY, all);
}

/** Выбранная расцветка вещей каталога: `id вещи → буква`. Переживает смену слота: студия собирается заново. */
export const readColours = (storage = globalThis.localStorage) => {
  const all = readJson(storage, COLOURS_KEY);
  return Object.fromEntries(Object.entries(all).filter(([, letter]) => /^[a-z]$/.test(String(letter))));
};
export function writeColour(storage, itemId, letter) {
  const all = readJson(storage, COLOURS_KEY);
  if (/^[a-z]$/.test(String(letter))) all[itemId] = letter;
  else delete all[itemId];
  return writeJson(storage, COLOURS_KEY, all);
}

/** Выбранная расцветка вещей игры: `id вещи → номер текстуры` (`game:accessories-13` → 2). Нет записи — у вещи её лицо. Переживает смену слота: студия собирается заново. */
export const readTextures = (storage = globalThis.localStorage) => {
  const all = readJson(storage, TEXTURES_KEY);
  return Object.fromEntries(Object.entries(all).filter(([id, index]) => /^game:[a-z-]+-\d+$/.test(id) && Number.isInteger(index) && index >= 0 && index < MAX_TEXTURES));
};
export function writeTexture(storage, modelId, index) {
  const all = readJson(storage, TEXTURES_KEY);
  if (Number.isInteger(index) && index >= 0 && index < MAX_TEXTURES) all[modelId] = index;
  else delete all[modelId];
  return writeJson(storage, TEXTURES_KEY, all);
}

/** Запись вещи игры в одной расцветке — «плитка варианта» (30.10.2026): тот же ключ вещи, свой id и номер текстуры; снимок и чтение модели берут номер из записи. */
export const wearTextureEntry = (entry, texture) => ({ ...entry, id: `${entry.id}#t${texture}`, texture, preview: "" });
