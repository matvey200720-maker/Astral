/*
 * «Интерьеры серверов»: «Предметы» — общая панель арены (`useInteriorsItems`) поверх работы интерьера: спрятанные вещи, облик вещи органами арены
 * (`ServerItemLook`: обычно пишется в листы вещи — `server-interiors-item-looks.js`, а «только эта вещь» — в её свой облик `own`,
 * `server-interiors-own-look.js`), «Из чего», щелчок по вещи в кадре и что из этого уходит кадру.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { itemElementWord } from "@modovik/climb-contract/recolor/item-elements";
import { createElementsOf } from "../items-panel/scene-elements.js";
import { deepTarget } from "../items-panel/use-scene-items.js";
import { useInteriorsItems } from "../majestic-interiors-editor/use-interiors-items.jsx";
import { interiorsItemCategory, interiorsModelTitle } from "../majestic-interiors-editor/interiors-items.js";
import { roomHex } from "../majestic-interiors-editor/majestic-interiors-entries.js";
import { sheetStudioSurface } from "../majestic-interiors-editor/majestic-sheet-pictures.js";
import { tr } from "../../../locales/ui.js";
import { sceneIsHeavy } from "./server-interiors-heavy.js";
import { useServerElementFacts } from "./use-server-element-facts.js";
import { useServerSurface } from "./use-server-surface.js";
import { isVagueWord, namelessWord } from "./server-interiors-thing-words.js";
import { surfaceRole } from "./server-interiors-surface-role.js";
import { hasSurface, surfacesFull, withSurface, withoutSurface } from "./server-interiors-sheet-edits.js";
import ServerItemLook, { ServerMultiLook } from "./ServerItemLook.jsx";
import ListGroup from "../../../components/ui/ListGroup.jsx";
import NavRow from "../../../components/ui/NavRow.jsx";
import { sheetAimSpec } from "../majestic-interiors-editor/majestic-sheets-data.js";
import {
  forgetGlossRefusals,
  useGlossRefused,
} from "./server-interiors-gloss-refusals.js";
import { useServerInteriorCapabilities } from "./use-server-interior-capabilities.js";
import {
  applyItemGloss,
  applyItemPage,
  applySheetFill,
  ITEM_NOTE_TEXT,
  itemsSharing,
  lookGroupsOf,
  ownLookAdapter,
  serverItemLookAdapter,
  sheetsByItem,
  stockItemSheets,
  unanimousGloss,
} from "./server-interiors-item-looks.js";
import { SHARED_ITEM_NOTE } from "./server-interiors-shared-sheets.js";
import {
  applyOwnFill,
  applyOwnGloss,
  applyOwnPage,
  effectiveLookGroups,
  ownCopiesCount,
  ownFrameLooks,
  ownLookGroups,
  ownOfKey,
} from "./server-interiors-own-look.js";
import { frameNumbers, hitInRoom, partsInWhole } from "./server-interiors-whole.js";
import { shellNumbers, withoutHiddenShell } from "./server-interiors-draft.js";
import { roomLabelOf } from "./server-interiors-rooms.js";
import { serverRoomTitle } from "./server-interiors-room-words.js";
import {
  exteriorCategoriesFor,
  exteriorCategoryResolver,
} from "./server-interiors-exterior-groups.js";
import { itemsSheetsNote } from "./server-interiors-items-note.js";
import { trFill } from "../../../locales/tr-fill.js";
import {
  SERVER_INTERIOR_MODELS_LIMIT,
  serverInteriorModelScene,
} from "@modovik/climb-contract/recolor/server-interiors/work-models";
import { GAME_COPY, MODELS_COPY } from "./models/models-copy.js";
import { useServerOverPictures } from "./use-server-over-pictures.js";
import {
  overModel,
  overName,
  oversOf,
  oversOfKeys,
  withOversBack,
  withoutOversOf,
  plateInRoom,
  surfacePlate,
  withOver,
  withOverLooks,
} from "./picture-over.js";

/* Слова панели «Предметы» этого редактора: инструмента «Цвет и блеск» здесь нет, правка листов — в «Листах». */
const SHEETS_LINK = Object.freeze([
  { tool: "sheets", label: "Открыть «Листы»" },
]);
/* Где ещё править — «Листы»; подпись строки короткая, чтобы помещалась (`server-interiors-items-note.js`). */
const itemsExtraOf = (outside, caps) => ({
  note: itemsSheetsNote(outside, caps),
  links: SHEETS_LINK,
});
/* Панель «Предметы» снаружи: группы здания по-человечески (`server-interiors-exterior-groups.js`), а не по имени модели; подпись детали — имя модели без подчёркиваний. */
const exteriorItemsOf = (exterior, diamond) => {
  const resolve = exteriorCategoryResolver(exterior);
  return Object.freeze({
    categories: exteriorCategoriesFor(diamond),
    categoryOf: (model) => resolve(model.name),
    titleOf: interiorsModelTitle,
  });
};

const NO_HIDDEN = Object.freeze([]);
/* Слова листа, что называют место: у такого листа роль по щелчку заменяет их целиком («Потолок», а не «Потолок · Стена 1»). */
const PLACE_WORDS = Object.freeze(["Пол", "Стена", "Потолок"]);
const namesPlace = (label) => {
  const base = String(label).replace(/\s+\d+$/, "");
  return PLACE_WORDS.some((word) => tr(word) === base);
};
/* Заливка выбранного листа в кадре (обычная у подсветки — 0,16). */
const SHEET_FILL = 0.3;
/* Что человек видит под курсором, по нормали грани (оси сцены — вверх Z): склон между полом и стеной не называется. */
const sideWord = (normal) => {
  const z = normal?.[2];
  if (!Number.isFinite(z)) return "";
  if (z > 0.7) return "Пол";
  if (z < -0.7) return "Потолок";
  return Math.abs(z) < 0.3 ? "Стена" : "";
};

/**
 * `tool`, `onTool` — инструмент редактора; `absent` — сцены не будет; `editLayer`, `layerWork` — из `useServerInteriorWork`; `unit`, `unitId`,
 * `room` — интерьер каталога и помещение; `itemCount` — сколько вещей помещения с наборами сущностей (убирать можно любую, кроме оболочки и
 * добавленных Astral); `label` — имя интерьера для
 * подписей отмены; `diamond` — здание Diamond снаружи; `frameAsset`, `frameSheets` — сцена кадра и её правимые листы, `source` — картинки
 * листов игры (по ним видно наложения); `numbers` — перевод номеров кадра в ключи работы (`frameNumbers`; без него — помещение `room`),
 * `allAsset` — вся общая сцена, когда кадр показывает все помещения разом (`frameAsset` тогда — выборка текущего).
 * `editWork` — правка всей работы интерьера (`useServerInteriorWork`); `overModels` — ставятся ли здесь свои объекты (политика проекта): тогда своя
 * картинка вещи с общим листом или на наложении встаёт плашкой поверх неё (`picture-over.js`); `frameEntry` — строка помещения общей сцены (перевод
 * грани в оси помещения), без общей сцены — `null`.
 * `oneFirst` — новый вид (V1, слово владельца 11.12: «чтобы я мог редачить только конкретные предметы»): выбранная вещь правится своей копией по
 * умолчанию, где установка её ставит; где не ставит (Majestic) — страница вещи прямо говорит, что правка ляжет на все такие вещи, и где есть плашки,
 * предлагает «Свою картинку» плашкой поверх.
 * Ответ: `kit` (панель и то, что отдать кадру, `useInteriorsItems`), `onThing(номер)` — щелчок по вещи в кадре, `hiddenEntities` и `entityLooks`
 * (свои облики вещей) кадру, `caps`, `simple` — штатные вещи для простого режима.
 */
export function useServerInteriorItems({
  interior,
  tool,
  onTool,
  onNotice,
  absent,
  editLayer,
  layerWork,
  outside,
  unit,
  unitId,
  room,
  itemCount,
  label,
  diamond,
  frameAsset,
  frameRoom = "",
  frameSheets,
  lockedSheets = null,
  source = null,
  numbers: given = null,
  allAsset = null,
  stockFiles = null,
  added = NO_HIDDEN,
  addedShownOnly = false,
  onSheetPlace = null,
  editWork = null,
  overModels = false,
  frameEntry = null,
  oneFirst = false,
}) {
  const codec = useMemo(
    () => given || frameNumbers({ unit, table: null, room }),
    [given, unit, room],
  );
  /* Спрятанные вещи: по ключам работы; кадру — номера вещей сцены (в общей — всех помещений), панели — своего помещения. */
  const hiddenNumbers = useMemo(() => {
    const out = [];
    for (const [key, edit] of Object.entries(layerWork.entities)) {
      if (!edit.hidden) continue;
      /* Снаружи ключ — номер части сцены; внутри — `<номер>` или `<помещение>:<номер>`. */
      out.push(outside ? Number(key) : codec.numberOf(key));
    }
    return out.filter(Number.isInteger);
  }, [layerWork.entities, codec, outside]);
  /*
   * Плашки спрятанных вещей до «Вернуть» (находка Ж, альфа 135): «Удалить» уносит их из работы (в игре плашка без вещи висела бы в воздухе), окно помнит
   * их по ключу вещи и ставит обратно при «Вернуть». Память окна: после закрытия интерьера «Вернуть» возвращает вещь без плашек, их возвращает отмена.
   */
  const keptOvers = useRef(new Map());
  const setHidden = useCallback(
    (list, hidden, text) => {
      const change = (current) => {
        const entities = { ...current.entities };
        for (const number of list) {
          const key = outside ? String(number) : codec.keyOf(number);
          if (hidden) entities[key] = { ...entities[key], hidden: true };
          else if (entities[key]) {
            const { hidden: _hidden, ...rest } = entities[key];
            if (Object.keys(rest).length) entities[key] = rest;
            else delete entities[key];
          }
        }
        return { ...current, entities };
      };
      /* Спрятанная вещь уходит из игры вместе со своими плашками картинки (`picture-over.js`, и у её предметов): плашка без вещи висела бы в воздухе. */
      const keys = !outside ? list.map((number) => codec.keyOf(number)) : [];
      const memo = (key) => `${interior.key}|${key}`;
      if (hidden && keys.length) {
        const gone = new Set(keys);
        for (const key of keys) {
          /* Уже спрятанная вещь: её плашки ушли прежним «Удалить», память о них не трогаем. */
          if (layerWork.entities[key]?.hidden) continue;
          const own = oversOfKeys(layerWork.models, [key]);
          if (own.length) keptOvers.current.set(memo(key), own);
          else keptOvers.current.delete(memo(key));
        }
        if (editWork && oversOfKeys(layerWork.models, gone).length)
          return editWork(
            (work) => ({ ...work, ...change({ entities: work.entities, sheets: work.sheets }), models: withoutOversOf(work.models, gone) }),
            text,
          );
      }
      const back = hidden ? [] : keys.flatMap((key) => keptOvers.current.get(memo(key)) || []);
      if (back.length && editWork) {
        for (const key of keys) keptOvers.current.delete(memo(key));
        return editWork(
          (work) => ({
            ...work,
            ...change({ entities: work.entities, sheets: work.sheets }),
            models: withOversBack(work.models, back, SERVER_INTERIOR_MODELS_LIMIT),
          }),
          text,
        );
      }
      return editLayer(change, text);
    },
    [editLayer, editWork, layerWork.models, layerWork.entities, codec, outside, interior.key],
  );
  /* Снаружи «Спрятать» нет совсем: здание в мире — запись карты игры, установка её не прячет (цвет, листы и картинка части правятся). */
  /* Где установка правки типов интерьера не ставит (у Majestic — политика арены Majestic), «Спрятать» выключено, а вещи остаются видны. */
  const caps = useServerInteriorCapabilities(interior.project);
  /* Листы, на которые блеск не ложится (сухой план и установка): их блеск тихо уходит из черновика, цвет и картинка остаются. */
  const glossRefused = useGlossRefused(interior.key, interior.title);
  /* Память отказов — пока открыт интерьер. */
  useEffect(() => () => forgetGlossRefusals(), []);
  const shining = useCallback(
    (names) =>
      names.filter((name) => !glossRefused.has(String(name).toLowerCase())),
    [glossRefused],
  );
  useEffect(() => {
    if (!glossRefused.size) return;
    const refusedIn = (sheets) =>
      Object.keys(sheets).filter(
        (name) =>
          sheets[name].gloss !== undefined &&
          glossRefused.has(name.toLowerCase()),
      );
    const names = refusedIn(layerWork.sheets);
    /* И в своих обликах вещей: тот же лист не умеет блестеть и в копии. */
    const owned = Object.entries(layerWork.entities)
      .map(([key, edit]) => [key, refusedIn(edit.own || {})])
      .filter(([, list]) => list.length);
    if (names.length || owned.length)
      editLayer(
        (current) =>
          owned.reduce(
            (layer, [key, list]) =>
              applyOwnGloss(layer, { key, names: list, gloss: null }),
            applyItemGloss(current, { names, gloss: null }),
          ),
        null,
        { quiet: true },
      );
  }, [glossRefused, layerWork.sheets, layerWork.entities, editLayer]);
  /* Оболочку помещения («стены, пол и потолок») не прячут вовсе: ни одной вещью, ни набором. */
  const shell = useMemo(() => shellNumbers(frameAsset), [frameAsset]);
  const allShell = useMemo(
    () => (allAsset ? shellNumbers(allAsset) : shell),
    [allAsset, shell],
  );
  const shownHidden = useMemo(
    () => hiddenNumbers.filter((number) => outside || !allShell.has(number)),
    [hiddenNumbers, allShell, outside],
  );
  const hidden = caps.hide ? shownHidden : NO_HIDDEN;
  /* Панели — спрятанное своего помещения. */
  const removed = useMemo(
    () =>
      allAsset
        ? shownHidden.filter((number) => codec.roomOf(number) === room)
        : shownHidden,
    [allAsset, shownHidden, codec, room],
  );
  /* Старый черновик со спрятанной оболочкой чистится, как только пришла сцена этого помещения: человек не должен установить то, чего в окне сделать нельзя. */
  useEffect(() => {
    if (outside || !frameRoom || frameRoom !== room) return;
    const keys = [...shell]
      .map((number) => codec.keyOf(number))
      .filter((key) => layerWork.entities[key]?.hidden);
    if (keys.length)
      editLayer((current) => withoutHiddenShell(current, keys), null, {
        quiet: true,
      });
  }, [shell, outside, frameRoom, codec, room, layerWork.entities, editLayer]);
  /* Вещи слоя «добавлено Astral» (номера кадра): их нет в расстановке сервера — ни своей копии, ни «Удалить» по одной. */
  const addedSet = useMemo(() => new Set(added || []), [added]);
  const isAdded = useCallback(
    (number) => !outside && addedSet.has(number),
    [outside, addedSet],
  );
  const addedNote = useCallback(
    (number) =>
      !isAdded(number)
        ? ""
        : addedShownOnly
          ? tr("Эту вещь на сервере ставит скрипт: удалить её Astral не может.")
          : tr("Эту вещь добавляет Astral: отдельно она не убирается."),
    [isAdded, addedShownOnly],
  );
  const removal = useMemo(
    () =>
      outside
        ? { removalReason: "" }
        : !caps.hide
          ? {
              removalNote: (number) =>
                addedNote(number) ||
                tr(
                  "Удаление на этом сервере пока не ставится: не проверено в игре.",
                ),
            }
          : {
              removed,
              removable: (number) =>
                Number.isInteger(number) &&
                codec.localOf(number) >= 0 &&
                codec.localOf(number) < itemCount &&
                !isAdded(number) &&
                !shell.has(number),
              removalNote: (number) =>
                addedNote(number) ||
                (shell.has(number)
                  ? tr(
                      "Стены, пол и потолок спрятать нельзя: без них в игре от помещения ничего не останется.",
                    )
                  : ""),
              onRemove: (numbers, text) => setHidden(numbers, true, text),
              onRestore: (numbers, text) => setHidden(numbers, false, text),
              removeLabels: {
                removed: "Вещь спрятана",
                restored: "Вещь возвращена",
              },
            },
    [removed, codec, shell, itemCount, setHidden, outside, caps, isAdded, addedNote],
  );

  /* Облик вещи — это правка её листов: какие листы у вещи, что на них уже лежит и орган арены поверх них. */
  const parts = useMemo(
    () => new Map((frameAsset?.parts || []).map((part) => [part.entity, part])),
    [frameAsset],
  );
  /* Вещи, у которых есть общие листы («Снаружи»): облик вещи их не берёт, и у вещи об этом сказано. */
  const lockedByNumber = useMemo(
    () =>
      lockedSheets?.length
        ? sheetsByItem(
            frameAsset,
            new Set(lockedSheets.map((sheet) => sheet.name)),
          )
        : null,
    [frameAsset, lockedSheets],
  );
  /* Свой облик ОДНОЙ вещи — только там, где установка ставит копию модели (`caps.itemOnly`), и только внутри. */
  const ownAllowed = caps.itemOnly && !outside;
  /*
   * Штатная вещь игры (модели в паке нет) красится по листам своей модели: установка кладёт перекрашенный словарь модели в контейнер слоя Astral,
   * без копии модели и без правки `.ytyp` (решение ведущей 04.12), — правка видна у всех таких вещей в игре. «Только эта вещь» (своя копия) — там,
   * где ставятся правки типов, и не у составной модели (`copyable: false`) и не у вещи слоя «добавлено Astral».
   */
  const isStock = useCallback(
    (key) => !outside && parts.get(key)?.own === false,
    [outside, parts],
  );
  /*
   * Выключатель перекраски листами модели (`caps.stockSheets`, решение ведущей 04.12, 02:13: в игре не проверено): выключен — штатная вещь как в альфе 132,
   * красится только своей копией там, где ставятся правки типов (`ownAllowed`); иначе — строка почему, листов у неё нет.
   */
  const stockOn = Boolean(caps.stockSheets);
  /* Альфа 132: почему штатной вещи нечем краситься (своей копии нет) — строка вместо органов; пусто — красится копией. */
  const stockLocked = useCallback(
    (key) => {
      if (!isStock(key)) return "";
      if (isAdded(key)) return ITEM_NOTE_TEXT.stockAddedOff;
      if (!caps.itemOnly) return ITEM_NOTE_TEXT.stockNotYet;
      return parts.get(key).copyable === false
        ? ITEM_NOTE_TEXT.stockComposite
        : "";
    },
    [isStock, isAdded, caps, parts],
  );
  /* Почему у штатной вещи нет «Только эта вещь» — строкой на её странице; пусто — переключатель есть. */
  const stockNote = useCallback(
    (key) => {
      if (!isStock(key)) return "";
      if (isAdded(key)) return ITEM_NOTE_TEXT.stockAdded;
      if (!caps.itemOnly) return ITEM_NOTE_TEXT.stockOneMajestic;
      return parts.get(key).copyable === false
        ? ITEM_NOTE_TEXT.stockComposite
        : "";
    },
    [isStock, isAdded, caps, parts],
  );
  /* Листы штатных вещей: только у самой вещи, в общие «Листы» они не входят. Выключатель выключен — только у вещей, что красятся копией. */
  const stock = useMemo(
    () =>
      stockItemSheets(
        frameAsset,
        new Set(
          [...parts.keys()].filter((key) =>
            stockOn ? isStock(key) : ownAllowed && isStock(key) && !stockLocked(key),
          ),
        ),
        { splitShared: stockOn },
      ),
    [frameAsset, parts, isStock, stockOn, ownAllowed, stockLocked],
  );
  /* Штатная вещь, чьи листы все в общих словарях игры: строка вместо органов (решение ведущей 04.12). Выключатель выключен — причина альфы 132. */
  const stockReason = useCallback(
    (key) => {
      if (!stockOn) return stockLocked(key);
      return isStock(key) && !stock.byNumber.has(key) && stock.shared.has(key)
        ? ITEM_NOTE_TEXT.stockShared
        : "";
    },
    [stockOn, stockLocked, isStock, stock],
  );
  /*
   * Вещи для строк штатной вещи (находка ведущей 04.12, 4): общая сцена (все помещения разом) — весь интерьер, иначе — помещение кадра, и строка
   * говорит «в этом помещении». Номера вещей общей сцены и выборки помещения разные — сравниваются модели, не номера.
   */
  const reachParts = useMemo(
    () =>
      allAsset
        ? new Map((allAsset.parts || []).map((part) => [part.entity, part]))
        : parts,
    [allAsset, parts],
  );
  /* Сколько вещей той же штатной модели: строка «в этом интерьере их». Вещь без модели — только она сама (без модели все части «одинаковые»). */
  const stockCount = useCallback(
    (key) => {
      const model = parts.get(key)?.model;
      if (!model) return 1;
      let count = 0;
      for (const part of reachParts.values())
        if (part.own === false && part.model === model) count += 1;
      return Math.max(count, 1);
    },
    [parts, reachParts],
  );
  const sheetByName = useMemo(
    () =>
      new Map(
        [...stock.sheets, ...frameSheets].map((sheet) => [sheet.name, sheet]),
      ),
    [stock, frameSheets],
  );
  /* Листы вещей, что есть в «Листах»; у штатной вещи, красимой копией, к ним добавляются свои листы. */
  const listedSheets = useMemo(
    () => sheetsByItem(frameAsset, new Set(frameSheets.map((sheet) => sheet.name))),
    [frameAsset, frameSheets],
  );
  const sheetsByNumber = useMemo(
    () => new Map([...listedSheets, ...stock.byNumber]),
    [listedSheets, stock],
  );
  /* Листы вещей всего интерьера (общая сцена) — для счёта «другие вещи с этим листом»; иначе — те же, что у кадра. */
  const reachSheetsByNumber = useMemo(() => {
    if (!allAsset) return sheetsByNumber;
    const stockKeys = new Set(
      [...reachParts.values()]
        .filter((part) => part.own === false)
        .map((part) => part.entity),
    );
    return new Map([
      ...sheetsByItem(allAsset, new Set(frameSheets.map((sheet) => sheet.name))),
      ...stockItemSheets(allAsset, stockKeys, { splitShared: stockOn }).byNumber,
    ]);
  }, [allAsset, sheetsByNumber, reachParts, frameSheets, stockOn]);
  /* Другие вещи (не той же модели), что носят листы `names`: перекрасятся вместе со штатной вещью. У вещи без модели — по номеру, в кадре. */
  const stockOthers = useCallback(
    (key, names) => {
      const model = parts.get(key)?.model;
      const wanted = new Set(names);
      let count = 0;
      if (!model) {
        for (const [other, list] of sheetsByNumber)
          if (other !== key && list.some((name) => wanted.has(name)))
            count += 1;
        return count;
      }
      for (const [other, list] of reachSheetsByNumber)
        if (
          reachParts.get(other)?.model !== model &&
          list.some((name) => wanted.has(name))
        )
          count += 1;
      return count;
    },
    [parts, sheetsByNumber, reachSheetsByNumber, reachParts],
  );
  /* Лист штатной вещи лежит в словаре игры (а не вшит в её модель): словарь могут носить и вещи вне интерьера — строка об этом всегда (находка ведущей 3). */
  const stockInDictionary = useCallback(
    (names) =>
      names.some((name) =>
        [...(stockFiles?.get(name) || [])].some((file) => file.endsWith(".ytd")),
      ),
    [stockFiles],
  );
  /* Штатная вещь, чьих листов в «Листах» нет: перехода туда ей не предлагаем — это тупик (её листы правятся на её странице). */
  const noSheetsPage = useCallback(
    (key) => isStock(key) && !listedSheets.get(key)?.length,
    [isStock, listedSheets],
  );
  /* Листы крупной вещи считаются вне кадра щелчка: пока их нет, у вещи «листов нет» и страница пишет «Считаю листы…». */
  const { ready: factsReady, version: factsVersion } =
    useServerElementFacts(frameAsset);
  const paintable = useCallback(
    (key) => outside || Boolean(parts.get(key)?.own) || stock.byNumber.has(key),
    [parts, outside, stock],
  );
  const everyElementsOf = useMemo(
    () => (frameAsset ? createElementsOf(frameAsset, { paintable }) : null),
    [frameAsset, paintable],
  );
  const pendingElements = useCallback(
    (key) => Number.isInteger(key) && paintable(key) && !factsReady(key),
    [paintable, factsReady],
  );
  /* Слово вместо внутреннего имени модели: по имени, листам (светильники) и разделу списка. */
  const sheetWordsOfModel = useMemo(() => {
    const words = new Map();
    for (const [entity, names] of sheetsByNumber) {
      const model = parts.get(entity)?.model;
      if (!model) continue;
      if (!words.has(model)) words.set(model, []);
      words.get(model).push(...names.map((name) => itemElementWord(name, "")));
    }
    return words;
  }, [sheetsByNumber, parts]);
  const exteriorItems = useMemo(
    () => exteriorItemsOf(interior.exterior, diamond),
    [interior, diamond],
  );
  const wordFacts = useCallback(
    (model) => {
      const sheets = sheetWordsOfModel.get(model.name);
      if (!outside) return { group: interiorsItemCategory(model), sheets };
      /* Снаружи разделы свои; «Прочее здание» и пропсы сервера именем вещи не служат. */
      const id = exteriorItems.categoryOf(model);
      if (id === "other" || id === "serverprops") return { group: "detail", sheets };
      return { groupLabel: exteriorItems.categories.find((one) => one.id === id)?.label, sheets };
    },
    [outside, exteriorItems, sheetWordsOfModel],
  );
  const nameless = useCallback(
    (model, title) => {
      const word = namelessWord(title, model.name, wordFacts(model));
      return word ? tr(word) : "";
    },
    [wordFacts],
  );
  /* Что взято щелчком в кадре: лист грани и слово по наклону — для имени части в панели. */
  const [aimed, setAimed] = useState(null);
  const elementsOf = useMemo(() => {
    if (!everyElementsOf) return null;
    /* `factsVersion` — досчиталась вещь: список спрашивают заново. */
    void factsVersion;
    return (key) => {
      if (pendingElements(key)) return [];
      const names = new Set(sheetsByNumber.get(key) || []);
      return everyElementsOf(key)
        .filter((one) => names.has(one.texture))
        .map((one) => {
          if (!(aimed?.key === key && aimed.material === one.texture && (aimed.side || aimed.thing))) return one;
          const place = aimed.side || aimed.role;
          if (place && namesPlace(one.label)) return { ...one, label: tr(place), sheetName: one.label };
          return { ...one, label: `${firstWord(key)} · ${one.label}` };
        });
    };
    /* Первое слово части: наклон оболочки или место в склеенной модели, а у вещи — её имя или вид. */
    function firstWord(key) {
      if (aimed.side || aimed.role) return tr(aimed.side || aimed.role);
      const model = { name: parts.get(key)?.model || "", shell: shell.has(key) };
      const base = interiorsModelTitle(model);
      return nameless(model, base) || base;
    }
  }, [everyElementsOf, pendingElements, sheetsByNumber, factsVersion, aimed, parts, shell, nameless]);
  /* Имя модели ни о чём не говорит («Вещь», «Деталь»): первое слово части берётся по месту щелчка. */
  const vagueAt = useCallback(
    (key) => {
      const model = { name: parts.get(key)?.model || "", shell: shell.has(key) };
      return isVagueWord(namelessWord(interiorsModelTitle(model), model.name, wordFacts(model)));
    },
    [parts, shell, wordFacts],
  );
  /* Поверхность под курсором: по сцене кадра целиком (в общей — всех помещений, номера сеток щелчка — её). */
  const surface = useServerSurface(allAsset || frameAsset, aimed);
  /* Последний щелчок по вещи: `{ key, meshIndex, face }` (номер сетки — сцены кадра целиком, как у `surface`). Помещение сменилось — забыт. */
  const lastHitRef = useRef(null);
  useEffect(() => {
    lastHitRef.current = null;
  }, [frameRoom, unitId]);
  /* Размеры исходных картинок плашек: подгонка в органе называется по ним; после повторного открытия читаются заново (`use-server-over-pictures.js`). */
  const [overPictures, knowPicture] = useServerOverPictures(layerWork.models);
  /* «Только эта поверхность», выбранная включателем, по листу вещи; пока не трогали — включено у уже отмеченной поверхности. */
  const [onlyChosen, setOnlyChosen] = useState({});
  /*
   * Щелчок в два шага (`useItemsAim`, `deep`; ТЗ владельца 03.12.2026): вещь, а у модели-набора — её предмет под курсором; следующий щелчок — лист грани.
   * Листы вещи — без ожидания подсчёта. Оболочка помещения — весь зал: у неё щелчок сразу берёт лист.
   */
  const deep = useMemo(
    () => ({
      sheetFirst: (key) => allShell.has(key),
      sheetsOf: (key) =>
        (sheetsByNumber.get(key) || []).map((texture) => ({ texture })),
      picked: (key, material, hit) => {
        /* Грань под щелчком — сторона и слой плашки своей картинки (`picture-over.js`): помнится и для щелчка, взявшего вещь целиком. */
        if (hit && Number.isInteger(hit.meshIndex)) lastHitRef.current = { key, meshIndex: hit.meshIndex, face: hit.faceIndex };
        setAimed(
          material
            ? /* Снаружи «пол» не отличить от крыши и земли: там называют сами листы. */
              {
                key,
                material,
                /* По наклону называется оболочка помещения; у вещи первым словом её имя или вид. */
                side: shell.has(key) && !outside ? sideWord(hit?.normal) : "",
                thing: !shell.has(key) && !outside,
                /* Склеенная модель без своего имени: «Потолок», «Стена», «Пол» по плоскости под курсором. */
                role: !shell.has(key) && !outside && vagueAt(key) ? surfaceRole(allAsset || frameAsset, { meshIndex: hit?.meshIndex, face: hit?.faceIndex }) : "",
                /* Сетка и треугольник под курсором — для фактов о поверхности. */
                meshIndex: hit?.meshIndex,
                face: hit?.faceIndex,
              }
            : null,
        );
      },
    }),
    [sheetsByNumber, shell, allShell, outside, allAsset, frameAsset, vagueAt],
  );
  const looks = useMemo(
    () => lookGroupsOf({ sheets: layerWork.sheets, sheetsByNumber }),
    [layerWork.sheets, sheetsByNumber],
  );
  /* Что выбрано переключателем «Что красить» у вещи (по ключу); пока не выбирали, вещь со своим обликом открывается в нём. */
  const [ownScopes, setOwnScopes] = useState({});
  /* «Из чего» показывает, что на листах вещи на деле: общие, перекрытые своим обликом. */
  const shownLooks = useMemo(
    () =>
      ownAllowed
        ? effectiveLookGroups({
            sheets: layerWork.sheets,
            sheetsByNumber,
            entities: layerWork.entities,
            unit,
            room: frameRoom,
            ...(allAsset ? { numberOf: codec.numberOf } : {}),
          })
        : looks,
    [
      ownAllowed,
      looks,
      layerWork.sheets,
      layerWork.entities,
      sheetsByNumber,
      unit,
      frameRoom,
      allAsset,
      codec,
    ],
  );
  /* Модели вещей по ключам — из открытых помещений: по ним счёт копий складывает одинаковые вещи. */
  const modelsByKey = useRef(new Map());
  useEffect(() => {
    /* `frameRoom` — помещение той сцены, чьи `parts` (они приходят вместе). */
    if (!frameRoom) return;
    for (const [number, part] of parts)
      modelsByKey.current.set(codec.keyOf(number), part.model);
  }, [parts, codec, frameRoom]);
  /* Для простого режима: штатные вещи помещения, что получат свою копию, и сколько тех, что копию получить не могут. */
  const simple = useMemo(() => {
    const items = [];
    let locked = 0;
    let composite = 0;
    if (!outside)
      for (const [number, part] of parts) {
        if (!isStock(number) || isAdded(number) || removed.includes(number))
          continue;
        if (!caps.itemOnly) locked += 1;
        else if (part.copyable === false) composite += 1;
        else if (stock.byNumber.has(number))
          items.push({
            number,
            key: codec.keyOf(number),
            model: part.model,
            names: stock.byNumber.get(number),
          });
      }
    return {
      items,
      locked,
      composite,
      modelOfKey: (key) => modelsByKey.current.get(key),
    };
  }, [outside, parts, isStock, isAdded, removed, caps, stock, codec]);
  /* Свои облики помещения — кадру; без них — null, и кадр идёт прежней дорогой. */
  const entityLooks = useMemo(
    () =>
      caps.itemOnly
        ? ownFrameLooks({
            entities: layerWork.entities,
            unit,
            room: frameRoom,
            ...(allAsset ? { numberOf: codec.numberOf } : {}),
          })
        : null,
    [caps.itemOnly, layerWork.entities, unit, frameRoom, allAsset, codec],
  );
  const lookAdapter = useMemo(
    () =>
      serverItemLookAdapter({
        stockReason,
        modelOf: (key) => parts.get(key)?.model,
        elementsOf,
        outside,
        fit: caps.fit,
        pictureless: outside && !caps.pictureOutside,
        studioOf: (element) =>
          sheetStudioSurface({
            project: interior.project,
            unitId,
            unitLabel: label,
            sheet: sheetByName.get(element.texture) || {
              name: element.texture,
              colour: element.colour,
              entry: null,
            },
            sheetLabel: element.label || element.texture,
          }),
      }),
    [
      parts,
      stockReason,
      elementsOf,
      outside,
      interior.project,
      unitId,
      label,
      sheetByName,
      caps,
    ],
  );

  const ownAdapter = useMemo(() => ownLookAdapter(lookAdapter), [lookAdapter]);

  const onItemLook = useCallback(
    (numbers, look, text) =>
      editLayer(
        (layer) =>
          applyItemPage(layer, {
            numbers,
            look,
            sheetsByNumber,
            looks: lookGroupsOf({ sheets: layer.sheets, sheetsByNumber }),
          }),
        text,
      ),
    [editLayer, sheetsByNumber],
  );
  const onSheetFill = useCallback(
    (textures, look, text) =>
      editLayer(
        (layer) =>
          textures.reduce(
            (current, texture) => applySheetFill(current, { texture, look }),
            layer,
          ),
        text,
      ),
    [editLayer],
  );
  const onGloss = useCallback(
    (number, gloss, text) =>
      editLayer(
        (layer) =>
          applyItemGloss(layer, {
            names: shining(sheetsByNumber.get(number) || []),
            gloss,
          }),
        text,
      ),
    [editLayer, sheetsByNumber, shining],
  );

  /* Тяжёлый кадр блеска не покажет — у ползунка так и сказано. */
  const heavyFrame = useMemo(() => sceneIsHeavy(frameAsset), [frameAsset]);

  /* Куда уходит правка вещи: `item` — только в её копию, `all` — в листы (везде, где они есть), `null` — копий здесь нет. */
  const scopeOf = useCallback(
    (number) => {
      if (!ownAllowed || isAdded(number)) return null;
      /* Выключатель штатных вещей выключен (альфа 132): штатная вещь красится только своей копией — охват один. */
      if (isStock(number) && !stockOn) return "item";
      /* Составная штатная модель своей копии не получает: только листы. */
      if (isStock(number) && parts.get(number)?.copyable === false) return null;
      const key = codec.keyOf(number);
      const own = ownOfKey(layerWork.entities, key);
      return ownScopes[key] ?? (oneFirst || Object.keys(own).length ? "item" : "all");
    },
    [ownAllowed, isAdded, isStock, stockOn, parts, codec, layerWork.entities, ownScopes, oneFirst],
  );
  /* Подсветка выбранного листа — ровно то, что изменит правка: общий лист светится везде, своя копия — только на вещи. Выключатель штатных вещей
     выключен — у штатной вещи без «Листов» подсветки нет (альфа 132). */
  const spotlight = useCallback(
    ({ key, material }) => {
      if (!material || scopeOf(key) === "item" || (!stockOn && noSheetsPage(key))) return null;
      const spec = sheetAimSpec(material);
      /* Пол и стены листа под тонким контуром не читаются: заливка гуще, пока лист не трогали; на своём цвете — обычная, чтобы не мешала. */
      return spec && !layerWork.sheets[material] ? { ...spec, fill: SHEET_FILL } : spec;
    },
    [scopeOf, stockOn, noSheetsPage, layerWork.sheets],
  );

  /* Своя картинка плашкой поверх вещи (ТЗ владельца 03.12.2026, п. Б): внутри, где ставятся свои объекты и известно помещение кадра. */
  const overAllowed = Boolean(overModels && !outside && editWork && frameRoom && frameAsset);
  const overScene = overAllowed ? serverInteriorModelScene(Number.parseInt(frameRoom, 16)) : "";
  const models = layerWork.models;
  /* Лист вещи `number` есть ещё у других вещей помещения. */
  const sharedOf = useCallback(
    (number, texture) => {
      for (const [other, names] of sheetsByNumber) if (other !== number && names.includes(texture)) return true;
      return false;
    },
    [sheetsByNumber],
  );
  /* Плашка с картинкой `found` (`{ picture, fit }`) на грани вещи `number` — листа `texture` (`sheet`) или вещи целиком (часть `runs`). */
  const putOver = useCallback(
    ({ number, key, texture, found, sheet, runs, piece = null, text }) => {
      const taken = (models || []).some((one) => one.name === overName(key, texture, piece));
      if (!taken && (models || []).length >= SERVER_INTERIOR_MODELS_LIMIT) {
        onNotice?.(trFill(GAME_COPY.full, SERVER_INTERIOR_MODELS_LIMIT), "info");
        return;
      }
      /* Щелчок кадра — в номерах сеток сцены целиком; грань ищется по выборке помещения (`frameAsset`), с её номерами. */
      const clicked = lastHitRef.current?.key === number ? hitInRoom(frameAsset, lastHitRef.current) : null;
      const box = frameAsset?.bounds;
      /* Без щелчка сторона грани — к середине помещения: табло на стене смотрит в зал. */
      const eye = box?.min && box?.max ? box.min.map((value, axis) => (value + box.max[axis]) / 2) : null;
      const plate = surfacePlate(frameAsset, { entity: number, sheet: sheet ? texture : null, runs, meshIndex: clicked?.meshIndex, face: clicked?.face, eye });
      if (!plate) {
        onNotice?.(tr("У этой вещи нет ровной грани под картинку."), "info");
        return;
      }
      knowPicture(found.picture.asset, found.picture.width, found.picture.height);
      const model = overModel({
        plate: plateInRoom(plate, frameEntry),
        picture: found.picture,
        fit: found.fit,
        scene: overScene,
        name: overName(key, texture, piece),
        label: MODELS_COPY.emblem,
      });
      editWork((work) => ({ ...work, models: withOver(work.models, { key, texture, piece, model }) }), text);
    },
    [models, onNotice, frameAsset, frameEntry, overScene, editWork, knowPicture],
  );
  /* Обычная правка листов вместе со снятием плашек `textures` вещи `key` — одним шагом отмены. */
  const dropOvers = useCallback(
    (key, textures, change, text, piece = null) =>
      editWork((work) => {
        const layer = change({ entities: work.entities, sheets: work.sheets });
        const left = textures.reduce((list, texture) => withOver(list, { key, texture, piece, model: null }), work.models);
        return { ...work, ...layer, models: left };
      }, text),
    [editWork],
  );

  /* Имя вещи для подписей отмены — то же, что в панели и под курсором. */
  const kitRef = useRef(null);
  const renderItemLook = useCallback(
    ({ item, element, part, selection }) => {
      /* Предмет модели-набора с несколькими листами (табличка: надпись, рамка, свет): деталь выбирают строкой ниже. */
      if (!element && part?.sheets?.length > 1)
        return <p className="fx-hint">{tr("Выберите деталь ниже: у каждой свой цвет, картинка и студия.")}</p>;
      const names = sheetsByNumber.get(item.key) || [];
      const glossNames = shining(names);
      const name = kitRef.current?.stage.nameOf?.(item.key) || "";
      const key = codec.keyOf(item.key);
      const own = ownAllowed ? ownOfKey(layerWork.entities, key) : null;
      const hasOwn = Boolean(own && Object.keys(own).length);
      const scope = scopeOf(item.key);
      const only = scope === "item";
      /* Штатная вещь листами модели: строка «у всех таких вещей в игре», без блеска (модель не меняется — блеск ставится только копией). */
      const stockSheets = stockOn && isStock(item.key) && !only;
      const asked = glossNames.length ? glossNames : names;
      /* Поверхность под курсором на странице её листа: можно ли покрасить одну и отмечена ли уже. */
      const picked = element && aimed?.key === item.key && aimed.material === element.texture ? surface : null;
      const island = picked?.state === "ready" ? picked.island : null;
      const sheetEdit = element ? layerWork.sheets[element.texture] : null;
      const marked = hasSurface(sheetEdit, island);
      const spotKey = element ? `${item.key}|${element.texture}` : "";
      const onlyState = island && {
        on: onlyChosen[spotKey] ?? marked,
        full: surfacesFull(sheetEdit, island),
        others: (sheetEdit?.islands?.length || 0) > (marked ? 1 : 0),
        /* Орган листа показывает цвет этой поверхности: у неотмеченной — «как в игре», хоть на листе и отмечены другие. */
        looks: marked ? looks : lookGroupsOf({ sheets: { ...layerWork.sheets, [element.texture]: undefined }, sheetsByNumber }),
      };
      const toItem = (change, text) =>
        editLayer(change, `${label}: ${name}: ${text}`);
      /* Плашки своей картинки этой вещи (по листам) и лист, на который легла бы картинка страницы. */
      /* Предмет модели-набора (табличка блока стены): у каждого своя плашка, хоть лист у них общий. */
      const piece = part && selection?.key === item.key && Number.isInteger(selection?.piece) ? selection.piece : null;
      const overs = overAllowed && !only ? oversOf(models, key, piece) : new Map();
      const mainTexture = lookAdapter.mainElement({ key: item.key })?.texture || "";
      const pageTexture = element ? element.texture : mainTexture;
      const over =
        overAllowed && !only && pageTexture
          ? { shared: overs.has(pageTexture) || sharedOf(item.key, pageTexture) }
          : null;
      const runs = part?.runs || null;
      /* Своей копии здесь нет (V1): сколько вещей заденет правка — строкой сверху, и чем поменять только эту. */
      const sharing = itemsSharing(sheetsByNumber, names);
      const oneNote =
        oneFirst && !caps.itemOnly && !outside && !isStock(item.key) && sharing > 1
          ? { count: sharing, over: Boolean(over) }
          : null;
      const pictureAt = (look, texture) => look?.elements?.find((one) => one.texture === texture) || null;
      const look = (
        <ServerItemLook
          pending={pendingElements(item.key)}
          frameSheets={frameSheets}
          source={source}
          heavy={heavyFrame}
          adapter={only ? ownAdapter : lookAdapter}
          item={item}
          element={element}
          looks={only ? ownLookGroups(own, item.key, names) : withOverLooks(looks, item.key, overs, overPictures)}
          over={over}
          name={name}
          gloss={
            only
              ? (unanimousGloss(own, asked) ??
                unanimousGloss(layerWork.sheets, asked))
              : unanimousGloss(layerWork.sheets, asked)
          }
          glossy={caps.gloss && (!outside || caps.glossOutside) && !stockSheets}
          glossSheets={names.length}
          shineless={names.length - glossNames.length}
          sharing={sharing}
          oneNote={oneNote}
          removed={removed}
          scope={scope}
          surface={picked}
          only={onlyState || null}
          onOnly={(value) => setOnlyChosen((chosen) => ({ ...chosen, [spotKey]: value }))}
          onSurfaceLook={(next, text) => {
            const found = next?.elements?.find((one) => one.texture === element.texture);
            editLayer((layer) => {
              const sheets = { ...layer.sheets };
              const now = sheets[element.texture] || {};
              const sheet = found?.colour ? withSurface(now, island, { colour: found.colour, tone: found.tone }) : withoutSurface(now, island);
              if (sheet) sheets[element.texture] = sheet;
              else delete sheets[element.texture];
              return { ...layer, sheets };
            }, `${label}: ${text}`);
            setOnlyChosen((chosen) => ({ ...chosen, [spotKey]: true }));
          }}
          fixedScope={!stockOn && ownAllowed && isStock(item.key)}
          stock={
            stockOn && isStock(item.key)
              ? {
                  count: stockCount(item.key),
                  whole: Boolean(allAsset),
                  others: stockOthers(item.key, element ? [element.texture] : names),
                  dictionary: stockInDictionary(element ? [element.texture] : names),
                  single: Boolean(element) || names.length === 1,
                  shared: element ? [] : stock.shared.get(item.key) || [],
                  note: stockNote(item.key),
                }
              : null
          }
          onScope={(value) =>
            setOwnScopes((chosen) => ({ ...chosen, [key]: value }))
          }
          ownNote={hasOwn}
          copies={
            only
              ? ownCopiesCount({
                  entities: layerWork.entities,
                  modelOfKey: (entity) => modelsByKey.current.get(entity),
                })
              : 0
          }
          onLook={(numbers, look, text) => {
            if (only)
              return toItem(
                (layer) =>
                  applyOwnPage(layer, {
                    key,
                    number: item.key,
                    names,
                    look,
                  }),
                text,
              );
            /* «Как в игре» всей вещи снимает и её плашки. */
            if (look === null && overs.size)
              return dropOvers(
                key,
                [...overs.keys()],
                (layer) => applyItemPage(layer, { numbers, look, sheetsByNumber, looks: lookGroupsOf({ sheets: layer.sheets, sheetsByNumber }) }),
                `${label}: ${text}`,
                piece,
              );
            return onItemLook(numbers, look, `${label}: ${text}`);
          }}
          onFill={(numbers, look, text, overOn) => {
            const found = pictureAt(look, mainTexture);
            if (numbers.length === 1 && numbers[0] === item.key && mainTexture) {
              if (overOn && found?.picture)
                return putOver({ number: item.key, key, texture: mainTexture, found, sheet: false, runs, piece, text: `${label}: ${name}: ${text}` });
              if (!found?.picture && overs.has(mainTexture))
                return dropOvers(key, [mainTexture], (layer) => applySheetFill(layer, { texture: mainTexture, look }), `${label}: ${text}`, piece);
            }
            const textures = numbers
              .map(
                (number) => lookAdapter.mainElement({ key: number })?.texture,
              )
              .filter(Boolean);
            onSheetFill([...new Set(textures)], look, `${label}: ${text}`);
          }}
          onElementLook={(_numbers, look, text, overOn) => {
            if (only)
              return toItem(
                (layer) =>
                  applyOwnFill(layer, {
                    key,
                    texture: element.texture,
                    look,
                  }),
                text,
              );
            const found = pictureAt(look, element.texture);
            if (overOn && found?.picture)
              return putOver({ number: item.key, key, texture: element.texture, found, sheet: true, runs, piece, text: `${label}: ${name}: ${text}` });
            if (!found?.picture && overs.has(element.texture))
              return dropOvers(key, [element.texture], (layer) => applySheetFill(layer, { texture: element.texture, look }), `${label}: ${text}`, piece);
            return onSheetFill([element.texture], look, `${label}: ${text}`);
          }}
          onGloss={(gloss, text) =>
            only
              ? toItem(
                  (layer) =>
                    applyOwnGloss(layer, { key, names: glossNames, gloss }),
                  text,
                )
              : onGloss(item.key, gloss, `${label}: ${name}: ${text}`)
          }
          onNotice={onNotice}
        />
      );
      /* На странице листа — отдельное явное действие вернуться ко всей вещи. */
      const body = element ? (
        <>
          <ListGroup>
            <NavRow
              title={tr("Вся вещь целиком")}
              onOpen={() => {
                setAimed(null);
                kitRef.current?.stage.onPick(item.key, undefined, null, null);
              }}
            />
          </ListGroup>
          {look}
        </>
      ) : (
        look
      );
      if (!lockedByNumber?.get(item.key)?.length) return body;
      return (
        <>
          <p className="fx-hint">{tr(SHARED_ITEM_NOTE)}</p>
          {body}
        </>
      );
    },
    [
      lockedByNumber,
      overPictures,
      sheetsByNumber,
      frameSheets,
      source,
      heavyFrame,
      lookAdapter,
      pendingElements,
      looks,
      layerWork.sheets,
      layerWork.entities,
      shining,
      outside,
      caps,
      label,
      onItemLook,
      onSheetFill,
      onGloss,
      onNotice,
      codec,
      removed,
      ownAllowed,
      scopeOf,
      ownAdapter,
      editLayer,
      oneFirst,
      isStock,
      stockOn,
      stockCount,
      stockOthers,
      stockInDictionary,
      allAsset,
      stockNote,
      stock,
      aimed,
      surface,
      onlyChosen,
      overAllowed,
      models,
      sharedOf,
      putOver,
      dropOvers,
    ],
  );

  /* Набор вещей по Shift: та же страница арены, облик — по листам каждой вещи набора. */
  const renderMultiLook = useCallback(
    ({ keys }) => (
      <ServerMultiLook
        stock={isStock}
        pending={keys.some(pendingElements)}
        adapter={lookAdapter}
        keys={keys}
        looks={looks}
        removed={removed}
        sharing={itemsSharing(
          sheetsByNumber,
          keys.flatMap((key) => sheetsByNumber.get(key) || []),
        )}
        onLook={(numbers, look, text) =>
          onItemLook(numbers, look, `${label}: ${text}`)
        }
        onNotice={onNotice}
      />
    ),
    [
      lookAdapter,
      pendingElements,
      looks,
      removed,
      sheetsByNumber,
      label,
      onItemLook,
      onNotice,
      isStock,
    ],
  );

  const extra = useMemo(() => {
    const base = itemsExtraOf(outside, caps);
    return { ...base, links: (number) => (noSheetsPage(number) ? [] : base.links) };
  }, [outside, caps, noSheetsPage]);
  const currentRoomLabel = (() => {
    const index = (unit?.mlo || []).findIndex((item) => roomHex(item) === room);
    return index < 0 ? "" : roomLabelOf(interior, unit.mlo[index], index);
  })();
  const kit = useInteriorsItems({
    active: tool === "items",
    casino: false,
    onTool,
    onNotice,
    absent,
    /* Человек свои файлы не выбирает: интерьер приходит с сервера по аккаунту; нет интерьера — слова об этом, без «Выбрать папку». */
    fix: null,
    removal,
    look: renderItemLook,
    /* Краска ложится на листы вещи, а лист общий: выключатель «Все такие» обещал бы то, чего нет. */
    sheetItems: {
      focus: (key, material) => Boolean(onSheetPlace?.(material, key)),
      elementsOf,
      looks: shownLooks,
      lookScope: false,
      renderMulti: renderMultiLook,
      deep,
      spotlight,
    },
    shellLabel: currentRoomLabel,
    /* Комнаты паков названы технически: узнанные — словами, прочие — «Комната N». */
    roomTitle: serverRoomTitle,
    nameless,
    /* Служебные модели пака сервера (тень, прокси, ложные детали, коллизия, LOD) в списке не нужны: в кадре их не видно. */
    hideService: true,
    exterior: outside ? exteriorItems : null,
    /* «Снаружи» описи нет: строка «кадр собран без описи» спорила бы с «каждая его модель выбирается отдельно» (находка ведущей 04.12). */
    ...(outside ? { emptyNote: null } : {}),
    extra,
  });
  kitRef.current = kit;
  const pickThing = kit.stage.onPick;
  const onThing = useCallback(
    (key, hit) => {
      onTool("items");
      /* Щелчок в кадре из другого инструмента — те же два шага, что в «Предметах». */
      const stage = kitRef.current?.stage;
      /* Щелчок кадра — в номерах сеток сцены целиком (в общей сцене — всех помещений): части вещи — в тех же номерах. */
      const partsOf = allAsset && stage?.partsOf ? (number) => partsInWhole(stage.partsOf(number)) : stage?.partsOf;
      const target = hit
        ? deepTarget({ asset: allAsset || frameAsset, selection: stage?.selection, partsOf }, deep, hit, key)
        : { material: null, piece: null };
      if (hit) deep.picked(key, target.material, hit);
      pickThing(key, "one", target.piece, target.material);
    },
    [pickThing, onTool, frameAsset, allAsset, deep],
  );

  return { kit, onThing, hiddenEntities: hidden, entityLooks, caps, simple };
}
