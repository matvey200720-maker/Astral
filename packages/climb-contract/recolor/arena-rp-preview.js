/*
 * Арена на GTA 5 RP: что из работы будет видно в игре и что нет — ДО «Применить» (09.12.2026).
 *
 * Зачем. На GTA 5 RP (RAGE MP) арена едет не пакетом `astral_places`, а контейнером `update.rpf` и только частью файлов (`packages/install-engine/arena-rp-parts.js`: четыре перекрытия типов игры
 * контейнер положить не может). Человек ставил арену ~4 минуты, а в игре менялось не всё, и узнавал об этом только по словам после установки. Окно говорит об этом до «Применить».
 *
 * Как считается. По работе (то, что человек поменял), теми же планировщиками, что и сборка (`arenaPanelPlates`, `arenaClothJobs`, `arenaEmblemPlates`, `arenaCoverPlates`), и по тем же правилам «едет / не едет»,
 * что у `arenaRpSplit` (зал `ASTRAL_ARENA_RP_HALL` по умолчанию выключен: правка вещей зала и звезда не едут). Идентификаторы групп — те же, что у слов после установки (`tasks/rp-places-groups.js`); тест
 * `arena-rp-preview.test.js` сверяет их с `ARENA_RP_SEEN_GROUPS` / `ARENA_RP_HIDDEN_GROUPS` и сам прогоняет имена файлов через `arenaRpSplit`, так что правила разойтись молча не могут.
 *
 * Чего здесь нет. Спрайты GTA 5 RP (наклейки колы и грязи) убраны у любой поставленной работы и в расчёт не входят: человек их не выбирал. Модуль чистый, ввода-вывода нет.
 */
import {
  ARENA_SLOTS,
  arenaClothJobs,
  arenaCoverPlates,
  arenaEmblemPlates,
  arenaPanelPlates,
  arenaSectionIsStock,
  normalizeArenasProject,
} from "./arenas.js";
import { shownPlaceModels } from "./place-models.js";

/** Серверы, у которых арена на RP идёт частью. У Majestic свой путь (клиент сервера иной), расчёта для него нет. */
export const ARENA_RP_PREVIEW_SERVER = "gta5rp";

/** Порядок групп «видно» в словах окна — как у `ARENA_RP_SEEN_GROUPS` в движке. */
export const ARENA_RP_PREVIEW_SEEN = Object.freeze([
  "facade",
  "hall-colours",
  "plates",
  "models",
]);
/**
 * Порядок групп «не видно»: пять групп движка (`ARENA_RP_HIDDEN_GROUPS`) и одна своя: `models-inside` — свои модели внутри зала. Файлы моделей на RP едут (группа `models` у движка), но внутри зала
 * игрой не проверено, что они видны из помещения: в «видно» их не пишем.
 */
export const ARENA_RP_PREVIEW_HIDDEN = Object.freeze([
  "hall-items",
  "star",
  "hall-panels",
  "models-inside",
  "cloths",
  "far",
]);

/* Разделы зала, чей общий вид ложится листами `v_62_*` (цвет зала): картинка на таком листе едет. */
const HALL_SHEET_SECTIONS = Object.freeze([
  "floor",
  "walls",
  "ceiling",
  "exits",
]);
const OUTSIDE_SLOTS = Object.freeze(["mazeSign", "outLogos", "outBanners"]);
const HALL_SLOTS = Object.freeze(
  ARENA_SLOTS.filter((id) => !OUTSIDE_SLOTS.includes(id)),
);

/**
 * Что из работы видно на GTA 5 RP и что нет.
 * `project` — работа арены (любая форма, нормализуется). Ответ: `{ applicable, empty, seen, hidden }`, группы — id, в порядке показа. `applicable: false` — работа не про GTA 5 RP
 * (выбран другой сервер), `empty: true` — в работе нет ничего, что ставится (стандарт: «Применить» снимает файлы).
 */
export function arenaRpPreview(project) {
  const normalized = normalizeArenasProject(project);
  const server = ARENA_RP_PREVIEW_SERVER;
  if (normalized.server !== server)
    return { applicable: false, empty: true, seen: [], hidden: [] };
  const settings = normalized[server];
  const changed = (id) =>
    Boolean(settings[id]) && !arenaSectionIsStock(id, settings[id]);
  const seen = new Set();
  const hidden = new Set();

  /* Здание снаружи: цвет и вид фасада, площадь — листы `sp1_10_*`; вдали у фасада свой слой (`buildFacadeLod`), его контейнер не кладёт. */
  if (changed("facade") || changed("plaza")) seen.add("facade");
  if (changed("facade")) hidden.add("far");

  /* Надпись, логотипы и баннеры снаружи: листы здания; объёмные места (буквы, щит, знак) и эмблемы — плашками. Полотна у арок по одному и их вид вдали — не едут. */
  for (const id of OUTSIDE_SLOTS) if (changed(id)) seen.add("facade");
  if (
    arenaCoverPlates(normalized).length ||
    arenaEmblemPlates(normalized).length
  )
    seen.add("plates");
  if (arenaClothJobs(normalized).length) {
    hidden.add("cloths");
    hidden.add("far");
  }

  /* Зал: пол, стены, потолок, знаки выхода, цвет кресел и автоматов — листы `v_62_*`. */
  for (const id of HALL_SHEET_SECTIONS)
    if (changed(id)) seen.add("hall-colours");
  if (settings.seats?.mode === "colour") seen.add("hall-colours");
  if (settings.objects?.atms === "colour") seen.add("hall-colours");

  /* Картинки экранов, табличек, эмблем зала и плакатов: общий вид места — листами зала, а полотна со своей картинкой — плашками-сущностями зала, которые контейнер не кладёт. */
  const platedSections = new Set(
    arenaPanelPlates(normalized).map((plate) => plate.section),
  );
  for (const id of HALL_SLOTS) {
    if (!changed(id)) continue;
    if (platedSections.has(id)) hidden.add("hall-panels");
    else seen.add("hall-colours");
  }

  /* Вещи зала: убрать или заменить кресла, автоматы, банкоматы, парковку и вещи по одной — правка `v_int_62.ytyp`, а он на RP не едет (зал выключен). */
  const seats = settings.seats;
  if (
    seats?.mode === "hidden" ||
    (seats?.model && seats.model !== "stadium") ||
    ["vending", "atms", "parking"].some(
      (key) => settings.objects?.[key] === "hide",
    ) ||
    changed("removed") ||
    changed("items")
  )
    hidden.add("hall-items");

  /* Звезда: своя картинка — модель и клипы, они едут только с залом; «убрать» — правка того же `v_int_62.ytyp`. */
  if (settings.star?.mode === "image" && settings.star.image?.asset)
    hidden.add("star");
  if (settings.star?.mode === "hidden") hidden.add("hall-items");

  /* Свои модели: снаружи едут, внутри зала — не проверено. */
  const models = shownPlaceModels(settings.models);
  if (models.some((item) => !String(item.scene || "").endsWith("-inside")))
    seen.add("models");
  if (models.some((item) => String(item.scene || "").endsWith("-inside")))
    hidden.add("models-inside");

  const seenList = ARENA_RP_PREVIEW_SEEN.filter((id) => seen.has(id));
  const hiddenList = ARENA_RP_PREVIEW_HIDDEN.filter((id) => hidden.has(id));
  return {
    applicable: true,
    empty: !seenList.length && !hiddenList.length,
    seen: seenList,
    hidden: hiddenList,
  };
}
