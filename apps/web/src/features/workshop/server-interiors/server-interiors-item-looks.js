/*
 * «Интерьеры серверов»: орган облика арены поверх листов интерьера. У вещи сервера нет своей копии модели — облик вещи это правка её листов, и
 * установка ставит лист на всех его местах во всех помещениях. Поэтому цвет, картинка и блеск вещи пишутся в `sheets` работы (свой облик
 * листа главнее общего цвета вещи, как в установке), а кадр рисует ровно то, что поставится. Здесь — перевод туда и обратно и адаптер органа; React здесь нет.
 *
 * Группы «как у арены» (`arena-item-looks.js`): `{ keys: [номер], kind, colour?, gloss?, elements? }`; `elements` — листы вещи с правкой.
 */

import { isScriptScreenSheet } from "@modovik/climb-contract/recolor/server-interiors/work";
import { withItemElement } from "@modovik/climb-contract/recolor/item-elements";
import { tr } from "../../../locales/ui.js";

/* Правила пояснений органа (формат `arena-item-look.jsx`: «когда — текст»). Ключи словаря — русские; перевод в месте отрисовки (`tr`). */
const ALWAYS = () => true;
const say = (text) => () => tr(text);

export const ITEM_NOTE_TEXT = Object.freeze({
  colour:
    "Цвет предмета красит листы этой вещи тоном по светотени: так он и ставится в игру — на всех местах этих листов.",
  keepPicture: "Лист со своей картинкой цвет не берёт.",
  main: "Своя картинка ложится на главный лист вещи целиком и растягивается по нему. Остальные листы — в «Из чего» или вторым щелчком по предмету в кадре.",
  mainFit:
    "Своя картинка ложится на главный лист вещи; как она встаёт, задаёт «Подгонка». Остальные листы — в «Из чего» или вторым щелчком по предмету в кадре.",
  sheetFit:
    "Картинка ложится на этот лист — на всех местах, где он стоит; как она встаёт, задаёт «Подгонка».",
  sheet:
    "Картинка ложится на этот лист целиком и растягивается по нему — на всех местах, где он стоит.",
  sheetColour:
    "Свой цвет ложится на этот лист тоном: рисунок на нём остаётся. Картинка и цвет на одном листе сменяют друг друга.",
  onlyColour: "Свой цвет ложится на этот лист тоном: рисунок на нём остаётся.",
  ownColour:
    "Цвет красит листы только этой вещи тоном по светотени: в игре у неё своя копия модели.",
  ownSheet:
    "Свой цвет ложится на этот лист только у этой вещи: рисунок на нём остаётся.",
  many: "Своя картинка ложится на главный лист каждой вещи; «Цвет» красит листы каждой вещи.",
  stockNotYet:
    "Своя копия штатной вещи на этом сервере пока не ставится: не проверено в игре.",
  stockComposite:
    "У этой вещи составная модель: своя копия таких вещей пока не ставится.",
  /* Строки штатной вещи игры: она красится по листам своей модели (они ставятся в контейнер слоя Astral, без копии модели и без правки `.ytyp`); эти —
     почему у неё нет «Только эта вещь» (своей копии) и что с вещью слоя «добавлено Astral». */
  stockOneMajestic:
    "Покрасить только эту вещь пока нельзя: нужна проверка в игре на Majestic.",
  /* Выключатель штатных вещей выключен (альфа 132): у вещи слоя со штатной моделью покраски нет. */
  stockAddedOff:
    "У вещи из слоя «добавлено Astral» штатная модель игры: своего цвета у неё пока нет.",
  stockAdded:
    "Вещь слоя «добавлено Astral»: листы её модели ставятся в игру. Если такую вещь ставит сервер своим скриптом, она придёт уже перекрашенной.",
  /* Все листы штатной вещи — в общих словарях игры (родители словаря типа, `mapdetail`): установка их не ставит (решение ведущей 04.12). */
  stockShared:
    "Лист общий для многих вещей игры — отдельно эту вещь перекрасить нельзя.",
  /* Проверка в живой игре: одна запись, чтобы сменить её одним местом, когда проверят (сейчас не проверено ни на одном сервере). */
  stockInGame: "В игре пока не проверено.",
  noSheets: "У этой вещи нет листов, которые можно менять.",
  overMain:
    "Своя картинка встаёт поверх этой вещи плашкой по размеру её грани: общий лист и другие места не меняются. Остальные листы — в «Из чего» или вторым щелчком по предмету в кадре.",
  overSheet:
    "Картинка встаёт поверх этой детали плашкой по её размеру: лист на других местах не меняется; как она встаёт, задаёт «Подгонка».",
});

/** Листы вещей сцены: номер вещи → имена её правимых листов (`editable` — имена правимых листов кадра). Геометрию не читает. */
export function sheetsByItem(asset, editable) {
  const names = new Map();
  const materials = asset?.materials || [];
  for (const mesh of asset?.meshes || []) {
    if (!Number.isInteger(mesh?.entity)) continue;
    const name = String(materials[mesh.material]?.name || "").toLowerCase();
    if (!name || !editable.has(name) || isScriptScreenSheet(name)) continue;
    let set = names.get(mesh.entity);
    if (!set) names.set(mesh.entity, (set = new Set()));
    set.add(name);
  }
  return new Map([...names].map(([entity, set]) => [entity, [...set]]));
}

/**
 * Листы штатных вещей `entities` (в «Листы» они не входят): `byNumber` — номер вещи → имена листов, что ставятся; `shared` — номер вещи → имена листов
 * из общих словарей игры (`stockShared` у записи листа кадра: установка их не ставит); `sheets` — записи листов той же формы, что у листов кадра.
 * `splitShared: false` — выключатель штатных вещей выключен (альфа 132): своей копией красятся и листы общих словарей, они идут в `byNumber`.
 * Наложения, грязь и зеркала не берутся.
 */
export function stockItemSheets(asset, entities, { splitShared = true } = {}) {
  const byNumber = new Map();
  const shared = new Map();
  const sheets = new Map();
  const materials = asset?.materials || [];
  for (const mesh of asset?.meshes || []) {
    if (!entities.has(mesh?.entity)) continue;
    const material = materials[mesh.material];
    const name = String(material?.name || "").toLowerCase();
    if (!name || material.decal || material.dirt || material.mirror) continue;
    if (isScriptScreenSheet(name)) continue;
    if (
      splitShared &&
      material.texture != null &&
      asset.textures?.[material.texture]?.stockShared
    ) {
      if (!shared.has(mesh.entity)) shared.set(mesh.entity, new Set());
      shared.get(mesh.entity).add(name);
      continue;
    }
    let set = byNumber.get(mesh.entity);
    if (!set) byNumber.set(mesh.entity, (set = new Set()));
    set.add(name);
    if (!sheets.has(name))
      sheets.set(name, {
        name,
        colour: material.colour || "#9a958c",
        surface: material.surface || "furniture",
        entry:
          material.texture == null
            ? null
            : asset.textures?.[material.texture] || null,
      });
  }
  const lists = (map) =>
    new Map([...map].map(([entity, set]) => [entity, [...set]]));
  return {
    byNumber: lists(byNumber),
    shared: lists(shared),
    sheets: [...sheets.values()],
  };
}

/** Сколько вещей помещения несут хотя бы один из листов `names`. */
export function itemsSharing(sheetsByNumber, names) {
  const wanted = new Set(names);
  let count = 0;
  for (const own of sheetsByNumber.values())
    if (own.some((name) => wanted.has(name))) count += 1;
  return count;
}

/* Одно значение поля у всех листов из списка или null. */
function unanimous(sheets, names, field) {
  if (!names.length) return null;
  const first = sheets[names[0]]?.[field];
  if (first === undefined) return null;
  return names.every((name) => sheets[name]?.[field] === first) ? first : null;
}

/** Общий блеск листов вещи или null. */
export const unanimousGloss = (sheets, names) =>
  unanimous(sheets, names, "gloss");

/* Свой облик листа, который общий цвет вещи не трогает: картинка, отделка, эффект цвета, тон наложения или «убран». */
const ownLook = (sheet) =>
  Boolean(
    sheet?.picture ||
    sheet?.finish ||
    sheet?.effect ||
    sheet?.tone ||
    sheet?.hidden,
  );

function elementOfSheet(name, sheet) {
  if (sheet?.picture)
    return [
      {
        texture: name,
        picture: { asset: sheet.picture, width: 1, height: 1 },
        fit: sheet.fit || "stretch",
      },
    ];
  if (sheet?.tone) return [{ texture: name, colour: sheet.tone, tone: true }];
  return sheet?.colour ? [{ texture: name, colour: sheet.colour }] : [];
}

/** Группы облика по листам работы: по одной на вещь, на чьих листах есть правка. */
export function lookGroupsOf({ sheets, sheetsByNumber }) {
  const groups = [];
  for (const [number, names] of sheetsByNumber) {
    const touched = names.some((name) => sheets[name]);
    if (!touched) continue;
    const elements = names.flatMap((name) =>
      elementOfSheet(name, sheets[name]),
    );
    /* Лист со своим обликом цвет вещи не берёт, поэтому общий цвет считается по остальным. */
    const colourable = names.filter((name) => !ownLook(sheets[name]));
    const colour = unanimous(sheets, colourable, "colour");
    const gloss = unanimousGloss(sheets, names);
    /* Блеск без цвета и картинки — тоже облик: его можно вернуть как в игре. */
    const group = {
      keys: [number],
      kind: elements.length ? "elements" : "gloss",
    };
    if (colour) group.colour = colour;
    if (gloss !== null) group.gloss = gloss;
    if (elements.length) group.elements = elements;
    groups.push(group);
  }
  return groups;
}

/* Запись листа с правкой `patch` (`null` и `undefined` снимают поле); пустая запись убирается. */
function patchSheets(sheets, names, patch) {
  const next = { ...sheets };
  for (const name of names) {
    const entry = { ...next[name] };
    for (const [field, value] of Object.entries(patch)) {
      if (value === null || value === undefined) delete entry[field];
      else entry[field] = value;
    }
    if (Object.keys(entry).length) next[name] = entry;
    else delete next[name];
  }
  return next;
}

const withSheets = (layer, sheets) => ({ ...layer, sheets });

/** «Цвет предмета»: листы вещи, кроме тех, где свой облик (картинка, отделка, «убран»); цвет вещи — тоном; `null` снимает цвет. */
export function applyItemColour(layer, { names, colour }) {
  const targets = names.filter((name) => !ownLook(layer.sheets[name]));
  return withSheets(
    layer,
    patchSheets(layer.sheets, targets, {
      colour: colour ? colour.toLowerCase() : null,
      fill: null,
      /* Цвет вещи ложится на листы целиком: отмеченные поверхности прежнего цвета не держат. */
      islands: null,
    }),
  );
}

/** Блеск вещи: на все её листы; `null` снимает. */
export function applyItemGloss(layer, { names, gloss }) {
  return withSheets(layer, patchSheets(layer.sheets, names, { gloss }));
}

/** «Вернуть как в игре»: на листах вещи не остаётся никакой правки. */
export function applyItemReset(layer, { names }) {
  return withSheets(
    layer,
    patchSheets(layer.sheets, names, {
      colour: null,
      fill: null,
      tone: null,
      picture: null,
      fit: null,
      islands: null,
      finish: null,
      effect: null,
      hidden: null,
      gloss: null,
    }),
  );
}

/**
 * Заливка одного листа органом (`look` арены с элементом этого листа или `null`): картинка и цвет сменяют друг друга и сменяют отделку и
 * «убран», блеск остаётся. Подгонка — поле картинки: без неё в элементе прежняя остаётся, «растянуть» не пишется. Элемент с меткой `tone`
 * (лист-наложение) пишет свой цвет тоном.
 */
export function applySheetFill(layer, { texture, look }) {
  const found = look?.elements?.find((one) => one.texture === texture) || null;
  const colour = found?.picture ? null : found?.colour || null;
  const patch = {
    picture: found?.picture?.asset || null,
    colour: found?.tone ? null : colour,
    tone: found?.tone ? colour : null,
    fill: null,
    finish: null,
    effect: null,
    hidden: null,
  };
  if (!found?.picture) patch.fit = null;
  else if (found.fit) patch.fit = found.fit === "stretch" ? null : found.fit;
  /* Места остаются только у картинки поверх картинки: отмеченные поверхности цвета картинке не места. */
  if (!found?.picture || !layer.sheets[texture]?.picture) patch.islands = null;
  return withSheets(layer, patchSheets(layer.sheets, [texture], patch));
}

/**
 * Итог со страницы вещи (`onLook` органа арены): `look` — `null` («как в игре»), `{ kind: "colour", colour }`, `{ kind: "elements" }` или
 * функция набора (Shift) `(модель, [номер], группа) => облик | undefined`. `looks` — группы до правки.
 */
export function applyItemPage(
  layer,
  { numbers, look, sheetsByNumber, looks = [] },
) {
  const namesOf = (number) => sheetsByNumber.get(number) || [];
  if (typeof look === "function") {
    let current = layer;
    for (const number of numbers) {
      const before = looks.find((group) => group.keys.includes(number)) || null;
      const wish = look(undefined, [number], before);
      if (wish === undefined) continue;
      if (wish?.kind === "colour") {
        current = applyItemColour(current, {
          names: namesOf(number),
          colour: wish.colour,
        });
        continue;
      }
      const wanted = wish?.elements || [];
      const gone = (before?.elements || []).filter(
        (element) => !wanted.some((one) => one.texture === element.texture),
      );
      for (const element of [...gone, ...wanted])
        current = applySheetFill(current, {
          texture: element.texture,
          look: wish,
        });
    }
    return current;
  }
  const names = [...new Set(numbers.flatMap(namesOf))];
  if (look === null) return applyItemReset(layer, { names });
  if (look.kind === "colour")
    return applyItemColour(layer, { names, colour: look.colour });
  let current = layer;
  for (const element of look.elements || [])
    current = applySheetFill(current, { texture: element.texture, look });
  return current;
}

/** Орган «только эта вещь»: копии модели картинка не ставится, поэтому только цвет — и слова о своей копии. */
export const ownLookAdapter = (adapter) => ({
  ...adapter,
  ownOnly: true,
  pictureless: true,
  noteRules: {
    item: [[ALWAYS, say(ITEM_NOTE_TEXT.ownColour)]],
    sheet: [[ALWAYS, say(ITEM_NOTE_TEXT.ownSheet)]],
    multi: [],
  },
});

/**
 * Страница, где своя картинка встаёт плашкой поверх вещи (`picture-over.js`: лист общий с другими местами или наложение): слова о картинке — про
 * плашку, а не про лист на всех местах. Слова о цвете — прежние.
 */
export function overLookAdapter(adapter) {
  return {
    ...adapter,
    noteRules: {
      ...adapter.noteRules,
      item: [
        [ALWAYS, say(ITEM_NOTE_TEXT.colour)],
        [ALWAYS, say(ITEM_NOTE_TEXT.keepPicture)],
        [(ctx) => ctx.main, say(ITEM_NOTE_TEXT.overMain)],
      ],
      sheet: [
        [ALWAYS, say(ITEM_NOTE_TEXT.overSheet)],
        [ALWAYS, say(ITEM_NOTE_TEXT.sheetColour)],
      ],
    },
  };
}

/**
 * Адаптер органа облика (`arena-item-look.jsx`): `stockReason(номер)` — почему штатная вещь игры не меняется (пусто — меняется), `modelOf(номер)` — имя модели,
 * `elementsOf(номер)` — правимые листы вещи (`createElementsOf`), `studioOf(элемент)` — холст студии на лист, `outside` — здание снаружи.
 * Своей копии модели, картинки вместо вещи и частей нет: этого установка не ставит; подгонка картинки листа — только с `fit`.
 * `pictureless` — своя картинка здесь не ставится (здание снаружи): ни рамки, ни студии, ни слов о картинке.
 */
export function serverItemLookAdapter({
  stockReason,
  modelOf,
  elementsOf,
  studioOf,
  outside = false,
  fit = false,
  pictureless = false,
}) {
  const elements = (key) =>
    (elementsOf?.(key) || []).map(({ wrap: _wrap, ...entry }) => entry);
  const main = (key) => elements(key).find((entry) => !entry.screen) || null;
  return {
    colourBesideElements: true,
    colourClearOnly: true,
    fitless: !fit,
    defaultFit: "stretch",
    pictureless,
    studio: null,
    noteRules: pictureless
      ? {
          item: [[ALWAYS, say(ITEM_NOTE_TEXT.colour)]],
          sheet: [[ALWAYS, say(ITEM_NOTE_TEXT.onlyColour)]],
          multi: [],
        }
      : {
          item: [
            [ALWAYS, say(ITEM_NOTE_TEXT.colour)],
            [ALWAYS, say(ITEM_NOTE_TEXT.keepPicture)],
            [(ctx) => ctx.main, say(ITEM_NOTE_TEXT[fit ? "mainFit" : "main"])],
          ],
          sheet: [
            [ALWAYS, say(ITEM_NOTE_TEXT[fit ? "sheetFit" : "sheet"])],
            [ALWAYS, say(ITEM_NOTE_TEXT.sheetColour)],
          ],
          multi: [[ALWAYS, say(ITEM_NOTE_TEXT.many)]],
        },
    keys: (item) => [item.key],
    reason: (item) => {
      const stock = outside ? "" : stockReason?.(item.key);
      if (stock) return stock;
      return elements(item.key).length ? "" : ITEM_NOTE_TEXT.noSheets;
    },
    paintable: () => true,
    canReplace: () => false,
    canPart: () => false,
    paint: async (_item, colour) => ({ kind: "colour", colour }),
    elements: (item) => elements(item.key),
    mainElement: (item) => main(item.key),
    elementStudio: (_item, _title, element) => studioOf(element),
    modelKey: (key) => modelOf(key),
    pictureMany: (picture) => ({
      look: (_model, [key], current) => {
        const lead = main(key);
        return lead
          ? withItemElement(current, {
              texture: lead.texture,
              picture,
              fit: "stretch",
            })
          : undefined;
      },
    }),
    paintMany: async (_keys, colour) => ({
      look: () => ({ kind: "colour", colour }),
      failed: new Map(),
    }),
  };
}
