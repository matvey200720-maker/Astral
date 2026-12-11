/*
 * Корзинка своей картинки остановок и будок (V1, правило владельца: на своём — корзинка, без подтверждения; ведущая 11.12).
 *
 * Корзинка у части убирает картинку из работы: часть забывает её, выбранная — встаёт «Как в игре». Сам файл лежит в
 * хранилище окна под отпечатком и не трогается: его может держать другая часть, другой вид, другая мастерская или
 * «Отменить». В игру уходят только картинки, на которые ссылается работа (`busStopsImages`).
 *
 * Вид остановки или будки, чей облик после корзинки совпал с общим, снова «как у всех»: правок у него не осталось, и
 * «Вернуть всё» гаснет, если их не осталось нигде.
 */

import { normalizeBusStopsProject } from "@modovik/climb-contract/recolor/busstops";
import { normalizeBooths } from "@modovik/climb-contract/recolor/busstop-booths";

/** Правка части, что убирает её картинку (гифку — тоже): выбранная картинка встаёт «Как в игре», подгонка остаётся. */
export function dropPicturePatch(settings) {
  const { animation: _animation, ...rest } = settings?.image || {};
  return {
    image: { ...rest, asset: null, name: "", width: 0, height: 0 },
    ...(settings?.mode === "image" ? { mode: "standard" } : {}),
  };
}

/* Облик без подгонки картинок, которых нет: после корзинки у части остаются её размер и сдвиг, а в игру они не идут. */
const bare = (look) => ({
  ...look,
  parts: Object.fromEntries(
    Object.entries(look.parts || {}).map(([id, surface]) => [
      id,
      surface?.image && !surface.image.asset
        ? { ...surface, image: null }
        : surface,
    ]),
  ),
});
const sameLook = (a, b) => JSON.stringify(bare(a)) === JSON.stringify(bare(b));

/* Свой облик вида, совпавший с общим, — снова «как у всех». */
function settle(types, all, where) {
  const type = types[where];
  if (!type?.own) return types;
  const { own: _own, ...look } = type;
  return sameLook(look, all)
    ? { ...types, [where]: { ...type, own: false } }
    : types;
}

/** Остановки: «Все» или вид `where` — после корзинки у вида без своих правок снимается «свой облик». */
export function settleBusStopType(input, where) {
  const project = normalizeBusStopsProject(input);
  if (where === "all") return project;
  const types = settle(project.types, project.all, where);
  return types === project.types ? project : { ...project, types };
}

/** Будки: «Обе» или будка `where` — то же. */
export function settleBoothType(input, where) {
  const project = normalizeBusStopsProject(input);
  if (where === "all") return project;
  const booths = normalizeBooths(project.booths);
  const types = settle(booths.types, booths.all, where);
  return types === booths.types
    ? project
    : { ...project, booths: { ...booths, types } };
}
