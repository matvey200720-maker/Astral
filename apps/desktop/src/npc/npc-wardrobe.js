/*
 * Какие вещи педа стоят в кадре окна «NPC» (13.12.2026).
 *
 * Файл `.ydd` педа держит не одного человека, а все его вещи сразу: по две-три вещи на каждую часть тела (`uppr_000_u`, `uppr_001_r`,
 * `lowr_000_u`, `lowr_001_u`, две головы, две-шесть причёсок). Игра при появлении берёт по одной вещи на часть тела и расцветку к ней
 * (раскладка `.ymt`, `npc-variation.js`), остальные в кадре не рисует. Окно прежде клало в кадр все вещи файла разом: два пиджака и две пары
 * брюк лежали одно в одном, и на экране выходили «рваная» одежда (кожа и чужая расцветка сквозь вещь — борьба глубины двух слоёв
 * на одном месте) и бесформенная причёска (шапка из всех причёсок). У 11 из 15 проверенных педов было так; у четырёх, где вещь на часть
 * тела одна, кадр был целым.
 *
 * Здесь выбор того же вида, что у «Закрепить вид»: первая вещь каждой части тела (номер 000), её первая расцветка. Имя вещи в файле — хэш
 * (`<часть>_<номер>_<буква>`, буква `u` — общая, `r` — по цвету кожи, `m`, `f` — по полу), поэтому имена восстанавливаются перебором.
 */

import { joaat } from "@modovik/rage-drawable";

/** Части тела педа по порядку игры (`availComp` в раскладке). */
export const PED_COMPONENTS = Object.freeze([
  "head",
  "berd",
  "hair",
  "uppr",
  "lowr",
  "hand",
  "feet",
  "teef",
  "accs",
  "task",
  "decl",
  "jbib",
]);

const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const MAX_NUMBER = 100;

let byHash = null;

/** Хэш имени вещи → `{ component, number }`. Таблица строится один раз: 12 частей × 100 номеров × 26 букв — немного. */
function names() {
  if (byHash) return byHash;
  byHash = new Map();
  for (const component of PED_COMPONENTS)
    for (let number = 0; number < MAX_NUMBER; number += 1)
      for (const letter of LETTERS)
        byHash.set(
          joaat(`${component}_${String(number).padStart(3, "0")}_${letter}`) >>>
            0,
          { component, number },
        );
  return byHash;
}

const TEXTURE_SHEET = new RegExp(
  `^(${PED_COMPONENTS.join("|")})_diff_(\\d{3})_`,
  "i",
);

/**
 * Часть тела и номер вещи: по хэшу имени; нет хэша в таблице — по листу цвета первой сетки (`uppr_diff_001_a_uni` → `uppr`, 1). `null` — не поняли.
 */
export function placeOfDrawable(drawable) {
  const named = names().get(Number(drawable?.hash) >>> 0);
  if (named) return named;
  for (const mesh of drawable?.meshes || []) {
    const match = TEXTURE_SHEET.exec(String(mesh.material?.textures?.diffuse));
    if (match)
      return { component: match[1].toLowerCase(), number: Number(match[2]) };
  }
  return null;
}

/**
 * Вещи в кадр: по одной (с наименьшим номером) на часть тела. Вещь, которую не удалось отнести к части тела, остаётся как есть: лучше лишний
 * слой, чем пропавшая одежда. `parts` — `[{ drawable }]` (как в `npc-reads.js`); ответ — те же записи, по порядку файла, и `shown` — подписи вещей.
 */
export function pinnedParts(parts) {
  const placed = parts.map((part) => ({
    part,
    place: placeOfDrawable(part.drawable),
  }));
  const first = new Map();
  for (const { place } of placed)
    if (place && !(first.get(place.component) <= place.number))
      first.set(place.component, place.number);
  const kept = placed.filter(
    ({ place }) => !place || first.get(place.component) === place.number,
  );
  return {
    parts: kept.map(({ part }) => part),
    shown: kept.map(({ place }) =>
      place
        ? `${place.component}_${String(place.number).padStart(3, "0")}`
        : "",
    ),
  };
}
