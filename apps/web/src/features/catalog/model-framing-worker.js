/*
 * Поток кадра модели (19.12.2026, смена ствола в карточке ганпака). Профиль окна на смене слайда: разбор GLB — единицы миллисекунд, а
 * 50–90 мс одного кадра съедала арифметика кадра — робастные границы (сортировка трёх осей по десяткам тысяч вершин) и вписывание
 * вращающейся витрины (`fitRotating`: 24 поворота × 1500 точек × ~25 шагов поиска). Это чистые числа на `Float32Array`, без сцены и WebGL,
 * и они уходят сюда; точки снимает окно (`visiblePoints` — обход сцены, ему нужны матрицы мешей).
 *
 * Сообщения окна: `{ id, type: "bounds", points }` → `{ id, bounds }` (`null` у пустой модели, иначе `{ min, max, center }` числами);
 * `{ id, type: "fit", points, options }` → `{ id, fit }`. Сбой — `{ id, error }`: окно посчитает то же у себя (`model-framing-client.js`).
 */

import { framingBounds, framingFit } from "./model-framing-task.js";

self.onmessage = (event) => {
  const { id, type, points, options } = event.data || {};
  try {
    if (type === "bounds")
      self.postMessage({ id, bounds: framingBounds(points) });
    else if (type === "fit")
      self.postMessage({ id, fit: framingFit(points, options) });
    else self.postMessage({ id, error: `неизвестная задача ${type}` });
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error) });
  }
};
