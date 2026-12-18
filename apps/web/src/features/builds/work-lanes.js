import { WORK_KINDS, gunSlotOf } from "../workshop/works/work-kinds.js";

/*
 * «Дорожка» работы мастерской: по ней сборка понимает, что стоящая в игре работа и её сохранённая копия из «Моих работ» — одна и та же,
 * и по ней же снимается отметка (`work-picks.js`). У видов «по стволу» (скин, покраска одежды) дорожка — вид + ствол/вещь, у остальных — вид.
 */

/** Дорожка по виду и месту работы. */
export function laneOf(kind, slot) {
  return WORK_KINDS[kind]?.perSlot ? `${kind}:${slot}` : kind;
}

/** Место работы, что стоит в игре: ствол или вещь из снимка, иначе плитка вида. */
export function slotOfItem(item) {
  const info = WORK_KINDS[item?.workKind];
  if (!info) return "";
  return info.perSlot
    ? gunSlotOf(item.work?.state ?? null) || item.slotId || ""
    : info.slotId || "";
}

/** Дорожка работы, что стоит в игре (`installedWorkItems`); `null` — вид работы окну неизвестен. */
export function laneOfItem(item) {
  return WORK_KINDS[item?.workKind]
    ? laneOf(item.workKind, slotOfItem(item))
    : null;
}

/** Чья это запись: дорожка и имя (запись сборки несёт имя не длиннее 80 знаков). У двух вещей одной категории дорожка общая, имя их различает. */
export const standingKey = (kind, slot, name) =>
  `${laneOf(kind, slot)}|${String(name ?? "")
    .trim()
    .slice(0, 80)}`;

/** Кадры стоящих работ по `standingKey`: что у работы в игре есть для картинки, когда в хранилище снимков её нет (покраска одежды, скин). */
export function picturesByStanding(items) {
  const found = new Map();
  for (const item of items || []) {
    const picture = item?.work?.picture;
    if (!picture || !laneOfItem(item)) continue;
    const key = standingKey(item.workKind, slotOfItem(item), item.name);
    if (!found.has(key)) found.set(key, picture);
  }
  return found;
}
