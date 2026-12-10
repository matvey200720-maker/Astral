/*
 * Машина с маячками из игры игрока — одна на сеанс окна и папку игры
 * (`readVehicleSirensCar` главного процесса). Отказ и «нечего показать» не
 * запоминаются: следующий вход спросит снова.
 */

import { readVehicleSirens } from "../../../../api.js";

const cars = new Map();

/** `{ status: "ready", glb, car, entry }`, `{ status: "unavailable", reason }` или `null` (главный процесс старше окна). */
export function loadVehicleSirens(gameRoot) {
  const root = String(gameRoot || "");
  if (!root) return Promise.resolve(null);
  if (!cars.has(root)) {
    const job = Promise.resolve()
      .then(() => readVehicleSirens({ gameRoot: root }))
      .then((result) => {
        if (result?.status === "ready" && result.glb && result.entry)
          return result;
        cars.delete(root);
        return result || null;
      })
      .catch((error) => {
        cars.delete(root);
        throw error;
      });
    cars.set(root, job);
  }
  return cars.get(root);
}

/* Для тестов: сеанс окна живёт долго, тестам нужен чистый. */
export function forgetVehicleSirens() {
  cars.clear();
}
