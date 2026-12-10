/*
 * «Интерьеры серверов»: правка листа — что кладут органы окна и что на листе главнее. Форма полей и старшинство — из договора работы
 * (`recolor/server-interiors/work.js`): `hidden` (лист прозрачный) → `picture` (+`fit`, нет поля — растянуто; `islands` — места картинки, нет поля — весь лист) → `finish` (отделка арены) → `effect` (эффект цвета) →
 * `colour` (+`fill` — ровная заливка, без него тон по светотени); `gloss` от них не зависит. `tone` — цвет самого листа-наложения тоном, главнее `colour`.
 * Чистые функции: пустая запись листа — `null`.
 */

import {
  SERVER_INTERIORS_FINISH_MODES,
  SERVER_INTERIORS_ISLANDS_LIMIT,
  SERVER_INTERIORS_SHEET_FITS,
  SERVER_INTERIORS_SHEET_ORDER,
  normalizeSheetFinish,
} from "@modovik/climb-contract/recolor/server-interiors/work";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";

const DEFAULT_FIT = "stretch";
/* Что показывает сам лист (без блеска): любое из этого сменяет остальные. */
const LOOK_FIELDS = [
  "colour",
  "light",
  "fill",
  "tone",
  "picture",
  "fit",
  "islands",
  "finish",
  "effect",
  "hidden",
];

const without = (sheet, ...fields) => {
  const next = { ...sheet };
  for (const field of fields) delete next[field];
  return next;
};
const kept = (sheet) => (Object.keys(sheet).length ? sheet : null);

/* Цвет или тон только в отмеченных поверхностях листа (`islands`, `surface-mask.js`). */
const placesOf = (sheet) => (sheet.islands?.length ? { islands: sheet.islands } : null);

/* Что показывает лист по каждому полю старшинства договора (`SERVER_INTERIORS_SHEET_ORDER`). */
const SHOWS = {
  hidden: (sheet) => (sheet.hidden ? { kind: "hidden" } : null),
  picture: (sheet) =>
    sheet.picture
      ? {
          kind: "picture",
          picture: sheet.picture,
          fit: SERVER_INTERIORS_SHEET_FITS.includes(sheet.fit)
            ? sheet.fit
            : DEFAULT_FIT,
          ...(sheet.islands?.length ? { islands: sheet.islands } : {}),
        }
      : null,
  finish: (sheet) =>
    sheet.finish ? { kind: "finish", finish: sheet.finish } : null,
  effect: (sheet) =>
    sheet.effect ? { kind: "effect", effect: sheet.effect } : null,
  colour: (sheet) =>
    sheet.tone
      ? { kind: "tint", colour: sheet.tone, tone: true, ...placesOf(sheet) }
      : sheet.colour
        ? {
            kind: sheet.fill ? "fill" : "tint",
            colour: sheet.colour,
            ...(sheet.light === "sheet" ? { light: "sheet" } : null),
            ...placesOf(sheet),
          }
        : null,
};

/** Что видно на листе по его правке: `{ kind: "hidden" | "picture" | "finish" | "effect" | "fill" | "tint", … }` или `null` — лист как в игре. */
export function sheetShows(sheet) {
  if (!sheet) return null;
  for (const field of SERVER_INTERIORS_SHEET_ORDER) {
    const found = SHOWS[field]?.(sheet);
    if (found) return found;
  }
  return null;
}

/** Своя картинка на лист (`null` — убрать картинку). Подгонка и места прежней картинки остаются у новой и уходят вместе с картинкой. */
export function withPicture(sheet, picture) {
  if (!picture) return kept(without(sheet, "picture", "fit", "islands"));
  /* Подгонка и места — только прежней картинки: отмеченные поверхности цвета картинке не места. */
  const stays = sheet?.picture ? ["fit", "islands"] : ["fit"];
  return {
    ...without(sheet, ...LOOK_FIELDS.filter((field) => !stays.includes(field))),
    picture,
  };
}

/** Места картинки на листе; без картинки или без мест поле не пишется. */
export function withIslands(sheet, islands) {
  const next = without(sheet, "islands");
  if (next.picture && islands?.length) next.islands = islands;
  return kept(next);
}

/** Подгонка картинки; «растянуть» — значение по умолчанию, поле не пишется. */
export function withFit(sheet, fit) {
  if (!sheet?.picture) return kept({ ...sheet });
  const next = without(sheet, "fit");
  if (SERVER_INTERIORS_SHEET_FITS.includes(fit)) next.fit = fit;
  return next;
}

/**
 * Цвет листа (`null` — снять). Заливка остаётся признаком цвета; картинка, отделка, эффект и «убран» уступают цвету. Новый цвет — с меткой «светлота от листа»
 * (`light: "sheet"`, ведущая 05.12.2026): средний пиксель листа становится ровно этим цветом. Записи без метки (прежние работы) красятся как раньше.
 */
export function withColour(sheet, colour) {
  if (!colour) return kept(without(sheet, "colour", "light", "fill", "tone"));
  const next = without(
    sheet,
    "tone",
    "picture",
    "fit",
    "islands",
    "finish",
    "effect",
    "hidden",
  );
  next.colour = String(colour).toLowerCase();
  next.light = "sheet";
  return next;
}

/* Та же поверхность: рамка и треугольники (в работе доли уже округлены, порядок ключей — любой). */
const sameSurface = (a, b) => String(a.rect) === String(b.rect) && String(a.triangles || "") === String(b.triangles || "");

/* Поверхности листа, отмеченные цветом: места картинки сюда не входят. */
const surfacesOf = (sheet) => (!sheet?.picture && (sheet?.colour || sheet?.tone) && sheet.islands) || [];

/** Эта поверхность уже отмечена цветом на листе. */
export const hasSurface = (sheet, island) => Boolean(island) && surfacesOf(sheet).some((place) => sameSurface(place, island));

/** Отмеченных поверхностей столько, сколько держит работа: эту больше не добавить. */
export const surfacesFull = (sheet, island) => surfacesOf(sheet).length >= SERVER_INTERIORS_ISLANDS_LIMIT && !hasSurface(sheet, island);

/**
 * «Только эта поверхность»: цвет (тон наложения — `tone`) только в отмеченных поверхностях. Поверхности копятся — цвет у листа один на все отмеченные;
 * цвет целиком, картинка, отделка и эффект их снимают.
 */
export function withSurface(sheet, island, { colour, tone = false }) {
  if (!island || !colour || surfacesFull(sheet, island)) return kept({ ...sheet });
  const next = without(sheet, ...LOOK_FIELDS);
  next[tone ? "tone" : "colour"] = String(colour).toLowerCase();
  if (!tone) next.light = "sheet";
  next.islands = [...surfacesOf(sheet).filter((place) => !sameSurface(place, island)), island];
  return next;
}

/** Вернуть поверхность к игре: остальные отмеченные остаются; последняя уносит и цвет листа. */
export function withoutSurface(sheet, island) {
  if (!hasSurface(sheet, island)) return kept({ ...sheet });
  const left = sheet.islands.filter((place) => !sameSurface(place, island));
  if (!left.length) return kept(without(sheet, ...LOOK_FIELDS));
  return { ...sheet, islands: left };
}

/** Тон листа-наложения (`null` — снять): цвет по светотени самого листа, прозрачность цела. Остальной вид листа уступает ему, блеск остаётся. */
export function withTone(sheet, colour) {
  if (!colour) return kept(without(sheet, "tone"));
  return {
    ...without(sheet, ...LOOK_FIELDS),
    tone: String(colour).toLowerCase(),
  };
}

/** «Залить» — ровной заливкой вместо тона по светотени. */
export function withFill(sheet, fill) {
  const next = without(sheet, "fill", ...(fill ? ["effect"] : []));
  if (fill) next.fill = true;
  return kept(next);
}

/**
 * Отделка арены: `patch` органа `FinishField` (поля настроек и `mode`). Пишется разобранной договором; «стандарт» отделку убирает. Узор,
 * картинка и градиент сменяют цвет и картинку листа; «Картинка» без файла лист не меняет — красить нечем.
 */
export function withFinish(sheet, patch) {
  const merged = { mode: "standard", ...sheet?.finish, ...patch };
  if (!SERVER_INTERIORS_FINISH_MODES.includes(merged.mode))
    return kept(without(sheet, "finish", "effect"));
  const finish = normalizeSheetFinish(merged);
  if (!finish) return kept({ ...sheet });
  return { ...without(sheet, ...LOOK_FIELDS), finish };
}

/**
 * Эффект цвета листа (договорный `normalizeColourEffect`): сменяет цвет, заливку, картинку, отделку и «убран»; «сплошной цвет» и `null` эффект снимают —
 * сплошной цвет у листа пишется полем `colour`.
 */
export function withEffect(sheet, value) {
  const effect = value ? normalizeColourEffect(value) : null;
  if (!effect || effect.mode === "solid") return kept(without(sheet, "effect"));
  return { ...without(sheet, ...LOOK_FIELDS), effect };
}

/** «Убрать лист»: прозрачный лист; правки под ним остаются и вернутся вместе с ним. */
export function withHidden(sheet, hidden) {
  const next = without(sheet, "hidden");
  if (hidden) next.hidden = true;
  return kept(next);
}
