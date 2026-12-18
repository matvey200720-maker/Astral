/*
 * Указатель штатных текстур для Astral ReShade (15.12.2026, только альфа).
 *
 * `astral-live-index.json` лежит рядом с дополнением. Группа — то, что человек перекрашивает
 * разом (трассеры, огонь, плитки карты); у группы — штатные текстуры игры с отпечатком
 * (`texture-fingerprint.js`), по которому дополнение узнаёт текстуру в кадре. Приложение
 * считает отпечатки по файлам игры ЭТОГО человека, поэтому указатель — его собственный:
 * в поставке текстур Rockstar нет, и отпечатки в репозиторий не кладутся.
 *
 * Этот модуль — только данные и проверка: что искать (`LIVE_SOURCES`, `LIVE_GROUPS`) и какой
 * вид у документа (`validateLiveIndex`). Чтение архивов — `apps/desktop/src/astral-live-index.js`.
 */

export const LIVE_INDEX_SCHEMA = 1;
export const LIVE_INDEX_FILE = "astral-live-index.json"; // то же имя — `RESHADE_ASTRAL_LIVE_INDEX_FILE` в reshade.js (проверяет тест)

/* ---------------------------------------------------------------- Где лежат словари
   `place` — `метка:путь`, как у читателя архивов (`game-archive-reader.js`): метка — файл .rpf
   в папке игры, путь — внутри него, вложенные .rpf — как каталоги. Порядок наложения: игра
   берёт `update/update.rpf` (носитель обновлений) поверх `x64*.rpf`; поэтому словарь из
   update.rpf — тот, что грузит игра. Читается то, что лежит в игре СЕЙЧАС (с установленными
   модами): дополнение видит именно такие байты. */

const ptfx = (archive) =>
  `update/update.rpf:x64/patch/data/effects/${archive}/core.ypt`;
const generic = (name) =>
  `update/update.rpf:x64/data/cdimages/scaleform_generic.rpf/${name}.ytd`;

const ROOFTOP = "x64c.rpf:levels/gta5/props/building/v_rooftop.rpf";

/* Модели флагов с тканью (опись `flags` мастерской): у каждой свой лист полотнища со своими байтами сжатия. */
export const FLAG_MODELS = Object.freeze([
  "prop_flag_us",
  "prop_flag_us_s",
  "prop_flag_usboat",
  "prop_flagpole_2b",
  "prop_flag_sa",
  "prop_flag_sa_s",
  "prop_flag_ls",
  "prop_flag_ls_s",
  "prop_flagpole_2c",
  "prop_flag_lsservices",
  "prop_flag_lsservices_s",
  "prop_flag_lsfd",
  "prop_flag_lsfd_s",
  "prop_flag_sapd",
  "prop_flag_sapd_s",
  "prop_flag_sheriff",
  "prop_flag_sheriff_s",
  "prop_flag_canada",
  "prop_flag_canada_s",
  "prop_flag_uk",
  "prop_flag_uk_s",
  "prop_flag_scotland",
  "prop_flag_scotland_s",
  "prop_flag_russia",
  "prop_flag_russia_s",
  "prop_flag_mexico",
  "prop_flag_mexico_s",
  "prop_flag_s",
  "prop_flag_ireland",
  "prop_flag_ireland_s",
  "prop_flag_france",
  "prop_flag_france_s",
  "prop_flag_eu",
  "prop_flag_eu_s",
  "prop_flag_japan",
  "prop_flag_japan_s",
  "prop_flag_german",
  "prop_flag_german_s",
]);

/* Группы панели Astral ReShade (`src/ui/live_model.cpp`, kGroups): так их зовёт дополнение. В указателе — только те, для которых есть цели; остальным панель пишет «Не найдено в этой игре». */
export const LIVE_PANEL_GROUPS = Object.freeze([
  "tracers",
  "blood",
  "fire",
  "explosion",
  "sparks",
  "smoke",
  "screen_hit",
  "roads",
  "road_marks",
  "water",
  "foliage",
  "flags",
  "billboards",
  "map",
  "map_sea",
  "blips",
  "weapon_skins",
  "clothes",
  "radar_masks",
]);

const TILE_ROWS = 3;
const TILE_COLS = 2;
export const TILE_NAMES = Object.freeze(
  ["minimap", "minimap_sea"].flatMap((stem) =>
    Array.from(
      { length: TILE_ROWS * TILE_COLS },
      (_, i) => `${stem}_${Math.floor(i / TILE_COLS)}_${i % TILE_COLS}`,
    ),
  ),
);

export const LIVE_SOURCES = Object.freeze([
  // Три копии ядра частиц: какую грузит игра, решает качество эффектов — берутся все.
  { id: "core", kind: "ypt", place: ptfx("ptfx.rpf"), variant: "ptfx" },
  {
    id: "core-hi",
    kind: "ypt",
    place: ptfx("ptfx_hi.rpf"),
    variant: "ptfx_hi",
  },
  {
    id: "core-lo",
    kind: "ypt",
    place: ptfx("ptfx_lo.rpf"),
    variant: "ptfx_lo",
  },
  {
    id: "graphics",
    kind: "ytd",
    place: "update/update.rpf:x64/textures/graphics.ytd",
  },
  {
    id: "minimap",
    kind: "ytd",
    place:
      "update/update.rpf:x64/patch/data/cdimages/scaleform_minimap.rpf/minimap.ytd",
  },
  ...TILE_NAMES.map((name) => ({
    id: name,
    kind: "ytd",
    place: generic(name),
  })),
  {
    id: "prop-flags",
    kind: "ytd",
    place: "x64c.rpf:levels/gta5/props/building/v_rooftop.rpf/prop_flags.ytd",
  },
  ...FLAG_MODELS.map((stem) => ({
    id: stem,
    kind: "yft",
    place: `${ROOFTOP}/${stem}.yft`,
    variant: stem,
  })),
]);

const CORE = ["core", "core-hi", "core-lo"];
const FLAG_SOURCES = ["prop-flags", ...FLAG_MODELS];
const SEA_TILES = TILE_NAMES.filter((name) => name.startsWith("minimap_sea"));
const LAND_TILES = TILE_NAMES.filter((name) => !name.startsWith("minimap_sea"));

/* ---------------------------------------------------------------- Группы
   `names` — точные имена текстур словаря (без регистра); `pattern` — регулярное выражение по
   имени, когда имён в игре несколько; `names: null` — все текстуры словаря. `palette` — у
   группы считается палитра главных цветов. Плитки `minimap_sea_*` — с прозрачным морем,
   `minimap_*` — непрозрачные (море чёрное или своё): палитры раздельные. */

export const LIVE_GROUPS = Object.freeze([
  {
    id: "tracers",
    sources: CORE,
    names: [
      "ptfx_bullet_tracer",
      "ptfx_bullet_tacer_heat",
      "ptfx_bullet_tracer_rg",
    ],
  },
  { id: "blood", sources: CORE, names: ["ptfx_blood_spray"] },
  {
    id: "fire",
    sources: CORE,
    names: [
      "ptfx_fire_v2",
      "ptfx_fire_v3",
      "ptfx_flipbook_fire_rgb",
      "ptfx_flipbook_fire1_rgb",
    ],
  },
  { id: "explosion", sources: CORE, pattern: "explosion_fireball" },
  { id: "sparks", sources: CORE, names: ["ptfx_sparks"] },
  { id: "smoke", sources: CORE, names: ["ptfx_smoke_wispy_anim"] },
  {
    id: "radar_masks",
    sources: ["graphics"],
    names: ["radarmasksm", "radarmasklg"],
  },
  { id: "screen_hit", sources: ["graphics"], names: ["dmg_overlay_fade"] },
  { id: "blips", sources: ["minimap"], names: ["blips_texturesheet_ng"] },
  { id: "map_sea", sources: SEA_TILES, names: null, palette: true },
  { id: "map", sources: LAND_TILES, names: null, palette: true },
  { id: "flags", sources: FLAG_SOURCES, pattern: "^prop_flag_" },
]);

/* ---------------------------------------------------------------- Проверка документа */

const HEX16 = /^[0-9a-f]{16}$/;
const HEX_COLOUR = /^#[0-9a-f]{6}$/;
const fail = (path, text) => {
  throw new TypeError(`astral-live-index: ${path}: ${text}`);
};

function checkPalette(palette, path) {
  if (
    !(palette?.opaque >= 0 && palette.opaque <= 1) ||
    !Array.isArray(palette.colors)
  ) {
    fail(path, "нужны opaque (0..1) и colors[]");
  }
  palette.colors.forEach((colour, i) => {
    if (
      !HEX_COLOUR.test(colour?.hex ?? "") ||
      !(colour.share >= 0 && colour.share <= 1)
    ) {
      fail(`${path}.colors[${i}]`, "нужны hex #rrggbb и share 0..1");
    }
  });
}

/* Отпечаток мипа 1 или 2: для игры, которая создаёт текстуру без верхних уровней. */
function checkDrop(drop, path) {
  for (const key of ["hash", "head"]) {
    if (!HEX16.test(drop?.[key] ?? "")) {
      fail(`${path}.${key}`, "нужны 16 шестнадцатеричных знаков");
    }
  }
  for (const key of ["w", "h", "mips"]) {
    if (!Number.isInteger(drop[key]) || drop[key] < 1) {
      fail(`${path}.${key}`, "целое не меньше 1");
    }
  }
}

function checkTexture(texture, path) {
  if (typeof texture?.id !== "string" || texture.id === "") {
    fail(path, "нет id");
  }
  if (!HEX16.test(texture.hash ?? "")) {
    fail(`${path}.hash`, "нужны 16 шестнадцатеричных знаков");
  }
  if (!HEX16.test(texture.head ?? "")) {
    fail(`${path}.head`, "нужны 16 шестнадцатеричных знаков");
  }
  for (const key of ["w", "h", "mips"]) {
    if (!Number.isInteger(texture[key]) || texture[key] < 1) {
      fail(`${path}.${key}`, "целое не меньше 1");
    }
  }
  if (!(
    typeof texture.format === "string" || Number.isInteger(texture.format)
  )) {
    fail(`${path}.format`, "имя из правил или номер DXGI");
  }
  const src = texture.src;
  if (
    typeof src?.archive !== "string" ||
    typeof src?.dict !== "string" ||
    typeof src?.name !== "string"
  ) {
    fail(`${path}.src`, "нужны archive, dict, name");
  }
  for (const key of ["drop1", "drop2"]) {
    if (texture[key] !== undefined) checkDrop(texture[key], `${path}.${key}`);
  }
  if (texture.palette !== undefined) {
    checkPalette(texture.palette, `${path}.palette`);
  }
}

/** Строгая проверка документа: бросает TypeError с путём к полю; вернёт сам документ. */
export function validateLiveIndex(doc) {
  if (doc?.schema !== LIVE_INDEX_SCHEMA) {
    fail("schema", `ожидалась ${LIVE_INDEX_SCHEMA}`);
  }
  if (!Array.isArray(doc.groups)) fail("groups", "нужен массив");
  const ids = new Set();
  doc.groups.forEach((group, g) => {
    if (typeof group?.id !== "string" || ids.has(group.id)) {
      fail(`groups[${g}].id`, "нет или повтор");
    }
    if (!LIVE_PANEL_GROUPS.includes(group.id)) {
      fail(`groups[${g}].id`, `«${group.id}» — нет такой группы у панели`);
    }
    ids.add(group.id);
    if (!Array.isArray(group.textures)) {
      fail(`groups[${g}].textures`, "нужен массив");
    }
    group.textures.forEach((texture, t) =>
      checkTexture(texture, `groups[${g}].textures[${t}]`),
    );
    if (group.palette !== undefined) {
      checkPalette(group.palette, `groups[${g}].palette`);
    }
  });
  return doc;
}
