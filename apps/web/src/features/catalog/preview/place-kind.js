import { isCatalogBundle } from "../../../catalog-utils.js";
import { partKindOf } from "../part-kind.js";
import { hasPartPackage } from "../part-workshop.js";

/*
 * Какие части открывают предпросмотр «места» (WP5, P1, 26.11.2026): штатная сцена мастерской с листами автора — дороги, дуб, куст, изгородь, земля, мегамолл. Лёгкий модуль без React: годится для
 * условия показа кнопки и для очереди видов (`preview-entry.js`, `wide-model.js`).
 *
 * Условие — то же, что у печи обложек (`apps/desktop/src/part-covers.js`: `SCENE_COVERS`, `sceneMatches`), в два хода. Здесь — первый: по слоту каталога и подписи части решается, какие штатные
 * сцены ей вообще подходят (у печи это вид части в черновике редукса: `roads-layer → roads`, `trees → oak`, `terrain → terrain`, `vegetation-world → terrain, oak, bush, hedge`, маппинг с
 * мегамоллом → megamall). Второй ход — хватает ли у автора листов сцены — делает Astral Desktop по заявке (`place-preview.js`) и отвечает кодом `PLACE_NO_MATCH`, а у части со своими моделями и картой автора — `PLACE_MODELS` (предпросмотра таких мест ещё нет).
 *
 * Слоты каталога (`packages/rpf-inspector/card.js: CATALOG_PLACEMENT`, `anatomy-names.js`): дороги — `roads`; деревья, земля, трава и растительность целиком — все `vegetation`, различаются подписью
 * части («Деревья», «Поверхность земли», «Трава и кусты», «Растительность»); мегамолл — полка `mega-mall`. Остальной маппинг («Ашан», «Завод», любой другой) вида не получает: кнопка на каждой
 * части маппинга, что в большинстве откажет «листов сцены нет», — шум.
 */

/** Кадр штатной сцены в окне — вид `places`; пусто — у части мест нет. */
export const PLACE_VIEW = "places";

/* Растительность целиком — все четыре сцены, как у печи (`SCENE_COVERS["vegetation-world"]`). */
const VEGETATION_ALL = Object.freeze(["terrain", "oak", "bush", "hedge"]);

const BY_SLOT = Object.freeze({
  roads: Object.freeze(["roads"]),
  "mega-mall": Object.freeze(["megamall"]),
});

/* Подпись части растительности → её сцены (по виду черновика редукса: `trees`, `terrain`, `grass`); «Трава и кусты» штатной сцены у печи не имеет. */
const BY_VEGETATION_LABEL = Object.freeze({
  Деревья: Object.freeze(["oak"]),
  "Поверхность земли": Object.freeze(["terrain"]),
  "Трава и кусты": Object.freeze([]),
});

/*
 * Работа мастерской из каталога (`publicationMode: "work"`, «Сакура · Astral» и прочие варианты растительности Astral, `apps/desktop/src/vegetation-works.js`): у неё код работы, а пакета с файлами
 * нет. Номер у неё облачный, и `hasPartPackage` (облачный номер = есть пакет) её пропускал: вид места просил пакет, каталог разрешения не давал, и на кадре вставала плашка «Не удалось
 * получить пакет этой части» (владелец, 18.12.2026). Видам, что строятся из пакета части, работа не годится; у работы растительности свой вид — сцена мастерской с её цветами (`WorkPlace.jsx`).
 */
const isWorkCard = (part) => part?.publicationMode === "work";

/* Есть ли у части пакет, из которого Desktop собирает место: номер, не сборка, пакет есть, и это не работа мастерской. */
const packaged = (part) => Boolean(part?.id) && !isCatalogBundle(part) && !isWorkCard(part) && hasPartPackage(part);

/** Работа растительности из каталога: код работы вида `vegetation`. Её место — штатные сцены мастерской с её цветами, без пакета и без Desktop. */
export const isVegetationWork = (part) =>
  isWorkCard(part) && part.work?.kind === "vegetation" && typeof part.work.code === "string" && part.work.code !== "";

/** Штатные сцены мастерской, подходящие части по слоту и подписи; пусто — вида нет. Порядок — как у печи. */
export function placeScenesOf(part) {
  if (!packaged(part)) return [];
  const slot = partKindOf(part);
  if (slot === "vegetation") {
    const label = String(part.categoryLabel || "").trim();
    return Object.hasOwn(BY_VEGETATION_LABEL, label) ? BY_VEGETATION_LABEL[label] : VEGETATION_ALL;
  }
  return Object.hasOwn(BY_SLOT, slot) ? BY_SLOT[slot] : [];
}

/**
 * Часть-ангар (P2, 28.11.2026): слот каталога `hangar` (так печь обложек выбирает `hangarCover`, `part-covers.js`). Предпросмотр — ангар автора: его модели на местах штатного ангара,
 * кадр `hangar-inside` (`HangarPlace.jsx`). Штатных сцен у такой части нет (`placeScenesOf` пуст).
 */
export const isHangarPart = (part) => packaged(part) && partKindOf(part) === "hangar";

/**
 * Часть-интерьер редукса (P4, 28.11.2026): слот каталога `interior` (у печи обложек — вид черновика `interiors`, `interiorRoute`). Предпросмотр — зал изнутри (`HallPlace.jsx`): сцена и глаз
 * те же, что снимает печь. Штатных сцен у такой части нет (`placeScenesOf` пуст).
 */
export const isInteriorPart = (part) => packaged(part) && partKindOf(part) === "interior";

/*
 * Ряд мастерской с моделями автора (16.12.2026, слово владельца: «сделать банкоматы и остановки и все короче как в мастерской»): часть со слотом каталога `atms` или `busstops` показывает
 * живую сцену своего редактора — все модели семейства в ряд, как в «Банкоматах» и «Остановках», только модели автора вместо одноимённых штатных (`PropsPlace.jsx`). Слот → семейство
 * моделей (`apps/desktop/src/place-preview-props.js: PROP_ROWS`).
 */
const PROPS_BY_SLOT = Object.freeze({ atms: "atm", busstops: "busstop" });

/** Семейство ряда мастерской у части (`atm` | `busstop`) или `""`. */
export const propsFamilyOf = (part) => (packaged(part) && Object.hasOwn(PROPS_BY_SLOT, partKindOf(part)) ? PROPS_BY_SLOT[partKindOf(part)] : "");

/** Вид предпросмотра места (`places`) или `""`. */
export const placeKindOf = (part) =>
  placeScenesOf(part).length || isHangarPart(part) || isInteriorPart(part) || propsFamilyOf(part) || isVegetationWork(part) ? PLACE_VIEW : "";

/* Набор подписей карточки загрузки сцены (`stage-loader/loader-kits.js`) по штатной сцене. */
export const PLACE_LOAD_KITS = Object.freeze({
  megamall: "building",
  roads: "terrain",
  terrain: "terrain",
  oak: "nature",
  bush: "nature",
  hedge: "nature",
});
