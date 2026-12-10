/*
 * «Интерьеры серверов»: свои новые объекты интерьера (28.11.2026, int-models). Хранятся в работе интерьера добавочным полем `models` —
 * списком моделей той же формы, что у мест мастерской (`recolor/place-models.js`: завод, ангар, арена, «Интерьеры магазинов»).
 * Здесь только нормализатор и пределы; `work.js` подключает его одной строкой.
 *
 * Сцена модели (`scene`) называет, где она стоит:
 *   • `mlo-<хеш>` — внутри помещения интерьера (хеш MLO, восемь шестнадцатеричных цифр, как у переключателя «Откуда смотреть»).
 *     Точка и поворот — в осях самого помещения (кадр интерьера строится из `.ytyp` без поворота экземпляра), поэтому в игру модель
 *     встаёт дописанной сущностью этого MLO как есть (`compile-mlo-models`), без пересчёта.
 *   • `outside` — снаружи (здание в мире). Пока не ставится: нужны карта и манифест, которых контейнер интерьера не принимает.
 *
 * Предел — как у арены: `PLACE_MODEL_LIMIT` (16) моделей на интерьер, размер 0,1–40 м, до 60 000 вершин у одной модели.
 * Модуль без зависимостей, кроме договора моделей мест.
 */

import {
  PLACE_MODEL_LIMIT,
  normalizePlaceModels,
  shownPlaceModels,
} from "../place-models.js";

/** Сколько своих объектов держит один интерьер (все его помещения вместе). */
export const SERVER_INTERIOR_MODELS_LIMIT = PLACE_MODEL_LIMIT;

const INSIDE_SCENE = /^mlo-[0-9a-f]{8}$/;
export const SERVER_INTERIOR_OUTSIDE_SCENE = "outside";

/** Сцена внутри помещения: `mlo-<восемь цифр>` по хешу MLO (число или строка). */
export const serverInteriorModelScene = (hash) =>
  `mlo-${(Number(hash) >>> 0).toString(16).padStart(8, "0")}`;

/** Хеш MLO из сцены внутри помещения; снаружи и негодная сцена — `null`. */
export const serverInteriorSceneHash = (scene) =>
  INSIDE_SCENE.test(String(scene || ""))
    ? Number.parseInt(String(scene).slice(4), 16) >>> 0
    : null;

const validScene = (scene) =>
  INSIDE_SCENE.test(scene) || scene === SERVER_INTERIOR_OUTSIDE_SCENE;

/**
 * Список объектов интерьера: форма и пределы — `normalizePlaceModels`; модель без годной сцены в работе не держится (куда её ставить — неизвестно);
 * не больше `SERVER_INTERIOR_MODELS_LIMIT`.
 */
export function normalizeInteriorModels(raw) {
  const list = normalizePlaceModels(raw).filter((item) =>
    validScene(item.scene),
  );
  return list.slice(0, SERVER_INTERIOR_MODELS_LIMIT);
}

/** Объекты, что уйдут в игру: не скрытые, внутри помещений (`outside` пока не ставится). */
export const installableInteriorModels = (models) =>
  shownPlaceModels(models).filter(
    (item) => serverInteriorSceneHash(item.scene) !== null,
  );

/** Есть ли у работы объекты (любые, в том числе скрытые и снаружи): пустая работа с ними пустой не считается. */
export const interiorHasModels = (work) =>
  Array.isArray(work?.models) && work.models.length > 0;
