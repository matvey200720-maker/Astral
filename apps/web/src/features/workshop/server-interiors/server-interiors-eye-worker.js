/* Точка глаза помещения или этажа (`server-interiors-eye.js`) в потоке: лучи по граням зала не занимают окно. */
import { floorEye, settleEye } from "./server-interiors-eye.js";

self.onmessage = ({ data }) => {
  const { id, asset, start, bounds, floor } = data;
  try {
    const eye = Number.isInteger(floor)
      ? floorEye(asset, floor)
      : settleEye(asset, start, bounds);
    self.postMessage({ id, eye });
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error) });
  }
};
