/*
 * Разборщики работ (`normalize…Project`, `parseProject`) сюда не импортируются: у билбордов и арен они тянут опись игры (сотни килобайт),
 * и один поток на все виды весил 1,2 МБ (250 КБ gzip — выше потолка куска). Рецепт получает разборщик своего вида вторым доводом — его
 * приносит поток этого вида (`tint-worker*.js`, список — `TINT_WORKERS` в `tint-kinds.js`).
 */
import { TINT_KINDS } from "./tint-kinds.js";
import { hueIn, ramp, rgbOf } from "./tint-pixels.js";

/*
 * Что перекрасить в штатной картинке вида по данным работы (10.12.2026, слово владельца про «Pink City»: «превьюшки — как мод будет
 * выглядеть … иначе многие не понимают, что у них ставится»).
 *
 * Рецепт вида — `(data) => слои | null`: `data` — работа, как её хранит редактор (разобранный JSON), слои — для `tintPixels`
 * (`tint-pixels.js`). `null` — красить нечего: работа в этом виде как в игре (все разделы «Как в игре», своя картинка без картинки), и штатная
 * картинка — честная обложка. Маски подобраны по самим штатным кадрам (`/assets/workshop-covers/<вид>.webp`, 320×200): где на них вода,
 * асфальт, крона, каркас остановки, небо, фасад арены, полотно щита. Поменяли штатный кадр — проверить маску (`test/tint-cover.test.js`).
 *
 * Разбор работы — тем же `normalize…` вида, что у редактора и установщика: старая работа читается так же, как её откроет редактор. Файл
 * грузит только поток подкраски (`tint-worker.js`): окну разборщики видов не нужны, ему хватает списка `tint-kinds.js`.
 */

/* Главный цвет отделки (`finish.js`: standard | mod | colour | pattern | image | gradient): цвет — как есть, узор и градиент — их цвета,
   своя картинка и «как в игре» — нечем красить. Ответ — `[[r, g, b], …]` (один или несколько цветов по высоте) или `null`. */
export function finishColours(item) {
  if (!item || typeof item !== "object") return null;
  const pick = (list) => {
    const colours = (list || []).map(rgbOf).filter(Boolean);
    return colours.length ? colours : null;
  };
  if (item.mode === "colour") {
    const look = item.look || {};
    if (look.mode && look.mode !== "solid")
      return pick([look.colour, look.colour2]);
    return pick([look.colour ?? item.colour]);
  }
  if (item.mode === "pattern") return pick(item.pattern?.colours?.slice(0, 1));
  if (item.mode === "gradient") return pick(item.gradient?.colours);
  return null;
}

/* Цвета по высоте → слой: один цвет — ровный, несколько — градиент сверху вниз в пределах `[top, bottom]` кадра. */
function paint(colours, top = 0, bottom = 1) {
  if (!colours?.length) return null;
  if (colours.length === 1) return { colour: colours[0] };
  const step = (bottom - top) / (colours.length - 1);
  return {
    gradient: { stops: colours.map((colour, at) => [top + step * at, colour]) },
  };
}

/* Облик воды или крон (`look`: solid | stripes | gradient… с `colour`, `colour2`). */
function lookColours(look) {
  if (!look) return null;
  const first = rgbOf(look.colour);
  if (!first) return null;
  const second =
    look.mode && look.mode !== "solid" ? rgbOf(look.colour2) : null;
  return second ? [first, second] : [first];
}

/* ── Маски штатных кадров ─────────────────────────────────────────────
   `px`: r, g, b; h (градусы), s, l (0…1); x, y — доли кадра. */

/* «Вода»: море у Венис-Бич — всё ниже горизонта, кроме тёплого песка, деревянного пирса и белой пены у берега. Отражение неба на воде
   серое и сжато WebP квадратами: маска по тону его рвала бы, поэтому вода — «не песок и не пирс». */
const seaMask = (px) => {
  const below = ramp(px.y, 0.15, 0.19);
  const warm = hueIn(px.h, 18, 70, 14) * ramp(px.s, 0.1, 0.22);
  const foam = ramp(px.l, 0.84, 0.93);
  return below * (1 - warm) * (1 - foam);
};

/*
 * «Дороги»: перекрёсток — серый асфальт; дома и газоны в правом верхнем углу, жёлтая и белая разметка — мимо. Левая полоса — рельсы в
 * бетоне переезда: это не асфальт, работа её не красит (замер 10.12: розовым выходил и щебень у рельсов).
 */
const asphaltMask = (px) => {
  const grey = 1 - ramp(px.s, 0.12, 0.28);
  const notLine = 1 - ramp(px.l, 0.7, 0.82);
  const notDark = ramp(px.l, 0.04, 0.1);
  const houses = ramp(px.x, 0.62, 0.7) * (1 - ramp(px.y, 0.34, 0.46));
  const rails = 1 - ramp(px.x, 0.36, 0.41);
  return grey * notLine * notDark * (1 - houses) * (1 - rails);
};

/* «Растительность»: дуб на чёрной плашке — крона: листва в тени тёмная, но цветная (оливковая, зелёная), а плашка за деревом — тёмно-серая
   без цвета, с полосами градиента; ствол внизу — мимо. */
const crownMask = (px) => {
  const lit = ramp(px.l, 0.025, 0.05);
  const coloured = hueIn(px.h, 40, 180, 25) * ramp(px.s, 0.08, 0.18);
  const pale = (1 - ramp(px.s, 0.08, 0.2)) * ramp(px.l, 0.12, 0.18);
  const leaf = Math.max(coloured, pale);
  const crown = 1 - ramp(px.y, 0.78, 0.86);
  const bark =
    hueIn(px.h, 15, 45, 10) * ramp(px.s, 0.2, 0.35) * ramp(px.y, 0.6, 0.72);
  return lit * leaf * crown * (1 - bark);
};

/* «Остановки»: три остановки на чёрной плашке — серый металл каркаса; горящие плакаты (яркие, цветные) и фон — мимо. */
const frameMask = (px) => {
  const metal = 1 - ramp(px.s, 0.14, 0.3);
  const lit = ramp(px.l, 0.08, 0.16);
  const notGlow = 1 - ramp(px.l, 0.72, 0.85);
  return metal * lit * notGlow;
};

/* «Таймциклы»: город днём — голубое небо в верхней части кадра; облака — светлые и белёсые там же. */
const skyMask = (px) => {
  const top = 1 - ramp(px.y, 0.46, 0.56);
  return top * hueIn(px.h, 185, 235, 20) * ramp(px.s, 0.15, 0.3);
};
const cloudMask = (px) => {
  const top = 1 - ramp(px.y, 0.4, 0.5);
  return top * (1 - ramp(px.s, 0.12, 0.25)) * ramp(px.l, 0.7, 0.85);
};

/* «Арены»: Maze Bank Arena — белый фасад кольцом посреди кадра; чёрная крыша, дороги и трибуны вокруг — мимо. */
const facadeMask = (px) => {
  const dx = (px.x - 0.5) / 0.31;
  const dy = (px.y - 0.47) / 0.21;
  const ring = 1 - ramp(Math.hypot(dx, dy), 0.9, 1.15);
  const white = (1 - ramp(px.s, 0.12, 0.25)) * ramp(px.l, 0.45, 0.6);
  return ring * white;
};

/* «Фонари»: ночная улица — тёплый натриевый свет лампы и его пятно на столбе и асфальте (оранжевые и жёлтые пиксели); тёмная ночь — мимо. */
const glowMask = (px) =>
  hueIn(px.h, 18, 58, 10) * ramp(px.s, 0.25, 0.45) * ramp(px.l, 0.16, 0.3);
/* Свет лампы на улице: освещённое вокруг головы фонаря (она в левой трети кадра, на высоте трети) — тем слабее, чем дальше. */
const LAMP_HEAD = Object.freeze({ x: 0.355, y: 0.315 });
const castMask = (px) => {
  const away = Math.hypot((px.x - LAMP_HEAD.x) * 1.6, px.y - LAMP_HEAD.y);
  return (1 - ramp(away, 0.05, 0.55)) * ramp(px.l, 0.06, 0.18);
};

/* «Билборды»: щит витрины — полотно в верхней части кадра (лист рекламы целиком: тёмные места рисунка тоже лист); опоры, каркас и
   чёрный фон за краем — мимо. */
const BOARD = Object.freeze({
  left: 0.18,
  right: 0.8,
  top: 0.25,
  bottom: 0.76,
});
const boardMask = (px) =>
  px.x > BOARD.left &&
  px.x < BOARD.right &&
  px.y > BOARD.top &&
  px.y < BOARD.bottom
    ? ramp(px.l, 0.015, 0.035)
    : 0;

/* ── Рецепты ─────────────────────────────────────────────────────────── */

const RECIPES = Object.freeze({
  water(data, { normalizeWaterProject }) {
    const sea = normalizeWaterProject(data).sea;
    if (!sea?.tint) return null;
    const colours = lookColours(sea.look);
    if (!colours) return null;
    /* Прозрачная вода показывает дно: цвета работы меньше, но он есть всегда. */
    const clear =
      Math.min(100, Math.max(0, Number(sea.transparency) || 0)) / 100;
    return [
      {
        mask: seaMask,
        ...paint(colours, 0.2, 1),
        strength: 0.95 - clear * 0.35,
        contrast: 0.9,
        blur: 2,
      },
    ];
  },

  roads(data, { normalizeRoadsProject }) {
    const asphalt = normalizeRoadsProject(data).parts?.asphalt;
    const colours = finishColours(asphalt);
    if (!colours) return null;
    const bright = Math.min(
      1.6,
      Math.max(0.4, (Number(asphalt.brightness) || 100) / 100),
    );
    const layer = {
      mask: asphaltMask,
      ...paint(colours, 0.3, 1),
      strength: 0.92,
      contrast: 0.85,
    };
    const base = colours[0];
    /* Светлота — цвета работы с её яркостью: «105 %» светлее цвета на пять сотых. */
    const lightness = Math.min(
      0.9,
      ((Math.max(...base) + Math.min(...base)) / 510) * bright,
    );
    return [{ ...layer, lightness }];
  },

  vegetation(data, { normalizeVegetationProject }) {
    const trees = normalizeVegetationProject(data).trees;
    if (!trees?.tint) return null;
    const colours = lookColours(trees.look);
    if (!colours) return null;
    const foliage = Math.min(
      1.5,
      Math.max(0.3, (Number(trees.foliage) || 100) / 100),
    );
    return [
      {
        mask: crownMask,
        ...paint(colours, 0, 0.8),
        strength: Math.min(0.95, 0.85 * foliage),
        contrast: 1.1,
        blur: 1,
      },
    ];
  },

  busstops(data, { normalizeBusStopsProject }) {
    const parts = normalizeBusStopsProject(data).all?.parts || {};
    const colours = finishColours(parts.frame);
    if (!colours) return null;
    return [
      {
        mask: frameMask,
        ...paint(colours, 0.3, 0.8),
        strength: 0.9,
        contrast: 0.9,
      },
    ];
  },

  sky(data, { normalizeLook, parseProject }) {
    /* Работа неба — проект таймциклов, как его сохраняет редактор; старые схемы разбирает тот же `parseProject`. */
    let look = null;
    try {
      look = parseProject(data).look;
    } catch {
      look = normalizeLook(data?.look ?? data);
    }
    /* Кадр штатной обложки — день: срез «День», середина (`LOOK_SLOT_GROUPS`). */
    const slot = look?.slots?.[6];
    const sky = slot?.sky;
    const zenith = rgbOf(sky?.zenith);
    const horizon = rgbOf(sky?.horizon);
    if (!zenith || !horizon) return null;
    const middle = rgbOf(sky?.middle);
    const stops = middle
      ? [
          [0, zenith],
          [0.25, middle],
          [0.48, horizon],
        ]
      : [
          [0, zenith],
          [0.48, horizon],
        ];
    const layers = [
      {
        mask: skyMask,
        gradient: { stops },
        strength: 0.95,
        contrast: 0.4,
        blur: 1,
      },
    ];
    const cloud = rgbOf(slot?.clouds?.colour);
    if (cloud)
      layers.push({
        mask: cloudMask,
        colour: cloud,
        strength: 0.7,
        contrast: 1,
      });
    /* Дымка таймцикла ложится на город лёгкой вуалью — как у кадра редактора в этот час. */
    const haze =
      rgbOf(look?.atmosphere?.horizonColour) || rgbOf(look?.atmosphere?.colour);
    if (haze)
      layers.push({
        /* Дымка — у горизонта, над дальними кварталами; ближний город и деревья свои цвета держат (замер 10.12: кроны выходили бурыми). */
        mask: (px) =>
          ramp(px.y, 0.42, 0.48) *
          (1 - ramp(px.y, 0.54, 0.64)) *
          (1 - ramp(px.s, 0.22, 0.4)),
        colour: haze,
        strength: 0.18,
        contrast: 1,
      });
    return layers;
  },

  lamps(data, { parseLampProject }) {
    const light = parseLampProject(data)?.light;
    const colour = rgbOf(light?.colour);
    if (!colour || light.off) return null;
    const power = Math.min(
      1.5,
      Math.max(0.2, (Number(light.intensity) || 100) / 100),
    );
    const reach = Math.min(
      1.5,
      Math.max(0.3, (Number(light.range) || 100) / 100),
    );
    return [
      { mask: glowMask, colour, strength: 0.95, contrast: 1, blur: 1 },
      {
        mask: castMask,
        colour,
        strength: Math.min(0.75, 0.45 * power * reach),
        keep: 1.08,
      },
    ];
  },

  arenas(data, { normalizeArenasProject }) {
    const project = normalizeArenasProject(data);
    const colours = finishColours(project?.[project.server]?.facade);
    if (!colours) return null;
    return [
      {
        mask: facadeMask,
        ...paint(colours, 0.3, 0.75),
        strength: 0.9,
        contrast: 0.9,
      },
    ];
  },

  billboards(data, billboards) {
    const project = billboards.normalizeBillboardsProject(data);
    /* Щит витрины штатной картинки (`BillboardsCover.jsx`): облик всех щитов, а если он «как в игре» — облик первого своего щита. */
    let look = project.all;
    if (billboards.billboardLookIsStock(look)) {
      const first = billboards
        .changedBillboards(project)
        .find((id) => billboards.billboardIsShield(billboards.billboard(id)));
      look = first ? billboards.billboardLookOf(project, first) : null;
    }
    if (!look || (look.mode !== "colour" && look.mode !== "gradient"))
      return null;
    const colours = (
      look.mode === "gradient" ? [look.colour, look.colour2] : [look.colour]
    )
      .map(rgbOf)
      .filter(Boolean);
    if (!colours.length) return null;
    return [
      {
        mask: boardMask,
        ...paint(colours, BOARD.top, BOARD.bottom),
        strength: 0.95,
        contrast: 0.12,
      },
    ];
  },
});

/** Виды, у которых есть рецепт: список окна (`tint-kinds.js`) должен совпадать с ним (`test/tint-cover.test.js`). */
export const RECIPE_KINDS = Object.freeze(Object.keys(RECIPES));

/**
 * Слои подкраски штатной картинки вида `kind` по работе `state` (строка JSON или объект) или `null`: красить нечего. `readers` — разборщики
 * работ по видам (`{ water: модуль воды, … }`), их приносит поток; нет разборщика вида — красить нечем.
 */
export function tintLayers(kind, state, readers) {
  if (!TINT_KINDS.has(String(kind || ""))) return null;
  const recipe = RECIPES[String(kind || "")];
  const reader = readers?.[String(kind || "")];
  if (!recipe || !reader) return null;
  let data = state;
  if (typeof state === "string") {
    try {
      data = JSON.parse(state);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== "object") return null;
  try {
    const layers = recipe(data, reader);
    return layers?.length ? layers : null;
  } catch {
    return null;
  }
}
