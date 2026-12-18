/*
 * Подставка под модель («Интерьеры», 16.12.2026; слово владельца 15.12: «своя модель на крутящейся подставке»).
 *
 * Отдельной вещи «подставка» в договоре моделей нет, и заводить её незачем: это ещё одна модель места — цилиндр с
 * серой картинкой, — а сама модель встаёт на неё и крутится (`motion: "spin"`, клип кости, как у штатных крутящихся
 * вещей). Всё остальное — обычные модели: подставку можно сдвинуть, перекрасить картинкой, скрыть или убрать.
 * Чистая функция `pedestalPlan` считает, где встанет подставка и насколько поднять модель; окно кладёт обе записи
 * одним действием (`useModelsEditor.putOnPedestal`), в игру едет то же, что и всегда.
 */

import {
  PLACE_MODEL_LIMITS,
  placeModelLift,
  placeModelSurfaceKind,
} from "@modovik/climb-contract/recolor/place-models";

/** Серая картинка 8 × 8 — «материал» подставки. */
const PEDESTAL_PICTURE =
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR42mPYue8oVsQwtCQA3QGPAfO2gU4AAAAASUVORK5CYII=";

/** Подпись подставки в списке моделей. */
export const PEDESTAL_LABEL = "Подставка";

/** Файл серой картинки подставки — как загруженный человеком PNG (проходит тот же путь, что любая картинка модели). */
export function pedestalFile() {
  const bytes = Uint8Array.from(atob(PEDESTAL_PICTURE), (char) =>
    char.charCodeAt(0),
  );
  const name = "pedestal.png";
  return typeof File === "function"
    ? new File([bytes], name, { type: "image/png" })
    : Object.assign(new Blob([bytes], { type: "image/png" }), { name });
}

const round = (value) => Math.round(value * 100) / 100;
const clamp = (value, [low, high]) => Math.min(high, Math.max(low, value));
/* Высота подставки, м: по росту модели, но не ниже колена и не выше пояса. */
const PEDESTAL_HEIGHT = Object.freeze([0.5, 1.2]);

/** Модель стоит на полу и это не картинка-плашка: подставка ей нужна и встанет. */
export function canStandOnPedestal(item) {
  if (!item || item.shape === "plate") return false;
  return placeModelSurfaceKind(item.normal || [0, 0, 1]) === "floor";
}

/**
 * Подставка под `item` (`unit` — его единичная сетка, как в `placeModelLift`): `{ pedestal, item }` — поля новой
 * модели-цилиндра (картинку и номер ей даёт окно) и что поменять у самой модели; `null` — модель не на полу или
 * это плашка.
 */
export function pedestalPlan(item, unit) {
  if (!canStandOnPedestal(item)) return null;
  const normal = item.normal || [0, 0, 1];
  /* Низ модели — середина минус то, насколько она опущена от середины («опора» договора). */
  const lift = placeModelLift(item, unit, normal);
  const bottom = item.position[2] - lift;
  const height = round(clamp(item.size * 0.9, PEDESTAL_HEIGHT));
  return {
    pedestal: {
      shape: "cylinder",
      label: PEDESTAL_LABEL,
      scene: item.scene,
      position: [
        item.position[0],
        item.position[1],
        round(bottom + height / 2),
      ],
      rotation: [0, 0, 0],
      normal: [0, 0, 1],
      size: clamp(height, PLACE_MODEL_LIMITS.size),
      motion: "none",
      distance: item.distance,
    },
    item: {
      position: [
        item.position[0],
        item.position[1],
        round(bottom + height + lift),
      ],
      motion: item.motion === "none" ? "spin" : item.motion,
    },
  };
}
