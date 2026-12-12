/*
 * Своё фото и эмблема на теле переживают перезапуск. Наклейку печатает только сцена витрины, а напечатанное живёт в памяти окна (`sticker-prints.js`), поэтому после перезапуска на персонаже фото пропадало до открытия редактора,
 * а «Применить» с вкладки «Тело» ставило тату без него. Напечатанное ложится в хранилище картинок мастерской и читается обратно, когда листы тела снова в кадре.
 */
import { zoneOfMaterial } from "@modovik/clothing/tattoo-zones";
import {
  readPackStickers,
  savePackStickers,
  savedStickerStamp,
  stickerPrintsOfProject,
  stickerSetStamp,
} from "./pack/pack-stickers.js";
import {
  rememberStickerPrint,
  stickerBakeKey,
  stickerPrintedUnder,
} from "./sticker-prints.js";

const slotOf = (modelId) => `tattoo:${modelId}`;
/* Запись по одной за раз (параллельные затёрли бы файлы друг друга), и только свежая: ползунок размера печатает на каждом шаге, а писать нужно последнее. */
const pending = new Map();
let writing = null;

/** Листы в кадре — тело для тату (зоны), а не вещь. */
export const isBodySheets = (names) =>
  [...names].some((name) => zoneOfMaterial(name) >= 0);

/** Вернуть напечатанное из хранилища в память окна; `true` — что-то вернулось. */
export async function restoreBodyPrints(project, modelId) {
  const wanted = (project?.stickers || []).filter(
    (sticker) => sticker?.id && !stickerPrintedUnder(modelId, sticker),
  );
  if (!modelId || !wanted.length) return false;
  const saved = await readPackStickers(slotOf(modelId), modelId);
  let restored = false;
  for (const sticker of wanted) {
    const print = saved.get(sticker.id);
    if (print?.key !== stickerBakeKey(sticker)) continue;
    rememberStickerPrint(modelId, sticker, print.key, print.byMaterial);
    restored = true;
  }
  return restored;
}

/** Записать напечатанное. Неполный набор (не все видимые наклейки напечатаны) не пишется: стёр бы прежнее. */
export function saveBodyPrints(project, modelId) {
  const entries = stickerPrintsOfProject(project);
  const printed = new Set(entries.map((entry) => entry.id));
  const slot = slotOf(modelId);
  const short = (project?.stickers || []).some(
    (sticker) => sticker.visible !== false && !printed.has(sticker.id),
  );
  if (modelId && !short && (entries.length || savedStickerStamp(slot))) {
    pending.set(slot, { modelId, entries });
    writing ||= writePending();
  }
  return writing || Promise.resolve();
}

async function writePending() {
  try {
    /* Первая запись — после текущей задачи: иначе `writing` обнулится раньше, чем ему дадут значение. */
    await null;
    while (pending.size) {
      const [slot, { modelId, entries }] = pending.entries().next().value;
      pending.delete(slot);
      if (savedStickerStamp(slot) !== stickerSetStamp(modelId, entries))
        await savePackStickers(slot, modelId, entries).catch(() => {});
    }
  } finally {
    writing = null;
  }
}
