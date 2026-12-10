/*
 * «Интерьеры серверов»: имена помещений в переключателе «Откуда смотреть» (решение владельца 27.11.2026). Имя — данные реестра: у записи поле `roomNames`
 * (`{ "<хеш MLO, 8 знаков>": "Главный зал", … }`), окно переводит его через `tr`. Нет имени — запасная подпись «Помещение N» (для скрытых паков).
 */
import { fill } from "../project-interiors-editor/project-interiors-text.js";
import { tr } from "../../../locales/ui.js";

/** Хеш помещения (MLO) в виде ключа `roomNames`: 8 знаков, нижний регистр. */
export const roomKeyOf = (room) =>
  Number(room.hash).toString(16).padStart(8, "0");

/** Подпись помещения: имя из реестра либо запасное «Помещение N» (номер — по порядку в паке, с 1). */
export function roomLabelOf(interior, room, index) {
  const name = interior?.roomNames?.[roomKeyOf(room)];
  return name ? tr(name) : fill(tr("Помещение {0}"), index + 1);
}

/** Хеши помещений пака, которым нет имени в `roomNames` (для сторожа готовности). */
export function unnamedRooms(interior, hashes) {
  return hashes.filter(
    (hash) => !interior?.roomNames?.[String(hash).toLowerCase()],
  );
}
