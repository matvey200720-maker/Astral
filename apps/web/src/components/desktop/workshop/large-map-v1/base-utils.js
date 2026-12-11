/*
 * Чистые помощники вида V1 большой карты: заводской проект «как в игре» и сравнение полей проекта с ним. Без React и без листов стилей:
 * ими пользуются и модели вкладок (`look-model.js`), и органы (`kit.jsx`).
 */
import { createDefaultWorldMap } from "@modovik/vector-map";

/** Заводской проект «как в игре»: к нему «Вернуть как было» (отдельного состояния на входе у редактора нет). */
let factory = null;
export const factoryMap = () => (factory ??= createDefaultWorldMap());

/** Равны ли значения поля проекта (массивы и объекты — по содержимому). */
export const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Отличается ли хоть одно поле из `keys` от заводского `base`. */
export const baseDiffers = (base, keys) =>
  keys.some((key) => !sameValue(base[key], factoryMap().base[key]));

/** Заводские значения полей `keys` одним патчем. */
export function baseDefaults(keys) {
  const base = factoryMap().base;
  return Object.fromEntries(keys.map((key) => [key, base[key]]));
}
