/* «Интерьеры серверов»: ключ вещи в работе. Номер вещи — как у кадра (`scene.js`), по этому же ключу его читает установка. */

import { roomHex } from "../majestic-interiors-editor/majestic-interiors-entries.js";

/** Ключ вещи в работе: `<номер>` в первом помещении интерьера, `<помещение>:<номер>` в остальных. */
export const entityKeyOf = (unit, roomHexValue, number) =>
  unit?.mlo?.[0] && roomHex(unit.mlo[0]) === roomHexValue
    ? String(number)
    : `${roomHexValue}:${number}`;
