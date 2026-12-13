/*
 * Реестр целей записи функций Astral в update.rpf (решение ведущей 04.12.2026): куда пишут работы мастерской (`<вид>-patches/<работа>/
 * manifest.json`, цель действия вида `update:/…`), анимации и слои движка вне папки слоя `x64/astral/`. Одно место: по нему считается остаток
 * после «Вернуть GTA V без модов» (`restore-residual.js`) — записи по этим путям, что не как в защищённой копии игры, — и группа остатка,
 * которую называет окно («карта 12, небо и погода 3»).
 *
 * Сторож — `tests/astral-write-targets.test.js`: пути берутся из кода функций (их константы и таблицы), у каждого должна быть группа здесь;
 * новая папка работ или новое место записи (поле цели действия в манифесте работы) без строки в стороже — красный тест.
 *
 * Не здесь:
 *  • папка слоя `x64/astral/` — её снимает лечение целиком (`direct-base-cleanup.js`), остатка там не бывает;
 *  • модов каталога с путями из их манифеста (дороги, одежда, RP-маршруты за переключателями) — их доказывает опись слоёв движка;
 *  • записи не в update.rpf: снег на земле (`update2.rpf`), звуковые AWC, фонари в `mods/`, DLC-паки `astral_*`.
 *  • `core.ypt` в чужом смонтированном архиве (`ptfx-entry-locator.js` переносит запись туда, где игра его читает) — путь не постоянный.
 *
 * Пути — в нижнем регистре, как их отдаёт поиск помощника.
 */
import { worldMapEntryGroup } from "./world-map-manifest-trust.js";

/*
 * Группы остатка в порядке показа. Подписи на шести языках — `apps/web/src/features/downloads/restore-residual-note.js` (сторож:
 * `src/test/restore-residual-note.test.js` сверяет список). `map`, `minimap`, `island` — функция карты (`worldMapEntryGroup`).
 */
export const ASTRAL_WRITE_GROUPS = Object.freeze([
  "map",
  "minimap",
  "island",
  "weather",
  "hud",
  "weapons",
  "effects",
  "vehicles",
  "water",
  "vegetation",
  "lights",
  "sound",
  "tattoos",
  "animations",
  "npc",
  "text",
]);

const SCALEFORM_GENERIC = "x64/data/cdimages/scaleform_generic.rpf";
const SCALEFORM_MINIMAP = "x64/patch/data/cdimages/scaleform_minimap.rpf";

/*
 * Правила: группа, функции (для чтения и сторожа), точные записи, образец пути и что спрашивать у поиска помощника (подстрока пути), чтобы
 * найти записи по образцу в обоих архивах. Порядок важен: первая подходящая строка даёт группу.
 */
const RULES = Object.freeze([
  {
    group: "minimap",
    functions: [
      "gps",
      "group-marker",
      "blip-icon",
      "minimap",
      "minimap-film-repair",
    ],
    entries: [
      "common/data/ui/hudcolor.dat",
      "common/data/ui/frontend.xml",
      ...[
        "commonmenu",
        "mpinventory",
        "mparrow",
        "mpmissmarkers128",
        "mpmissmarkers256",
        "mponmissmarkers",
        "mppublicmissioncreatoricons",
      ].map((dict) => `x64/textures/script_txds.rpf/${dict}.ytd`),
    ],
    /* minimap.gfx, minimap.ytd, фильмы интерьеров `int*.gfx` (файлы автора у мини-карты); фильм паузы и острова — раньше, у карты */
    pattern: new RegExp(
      `^${SCALEFORM_MINIMAP.replaceAll(".", "\\.")}/[a-z0-9_]+\\.(gfx|ytd)$`,
    ),
    search: [`${SCALEFORM_MINIMAP}/`],
  },
  {
    group: "minimap",
    functions: ["gps"],
    /* маршруты GPS: ~274 файла узлов, пишутся только изменённые */
    pattern: /^x64\/levels\/gta5\/paths\.rpf\/nodes\d+\.ynd$/,
    search: ["x64/levels/gta5/paths.rpf/"],
  },
  {
    group: "text",
    functions: ["minimap"],
    /* названия на карте: `global.gxt2` тринадцати языков (файлы автора у мини-карты) */
    pattern: /^x64\/patch\/data\/lang\/[a-z]+_rel\.rpf\/global\.gxt2$/,
    search: ["x64/patch/data/lang/"],
  },
  {
    group: "hud",
    functions: ["reticle", "kill-effect", "target-hp", "fonts"],
    entries: [
      `${SCALEFORM_GENERIC}/hud_reticle.gfx`,
      `${SCALEFORM_GENERIC}/hud_reticle.ytd`,
      `${SCALEFORM_GENERIC}/hud.gfx`,
      `${SCALEFORM_GENERIC}/mp_gamer_info.gfx`,
      `${SCALEFORM_GENERIC}/font_lib_efigs.gfx`,
      "x64/data/cdimages/scaleform_platform_pc.rpf/font_lib_efigs_pc.gfx",
    ],
  },
  {
    group: "weather",
    functions: [
      "timecycle",
      "sky-moon-body",
      "kill-effect",
      "screen-hit",
      "optimizer",
      "lamp-studio",
      "water",
      "draw-distance",
    ],
    entries: [
      "common/data/levels/gta5/weather.xml",
      "common/data/cloudkeyframes.xml",
      "common/data/clouds.xml",
      "common/data/visualsettings.dat",
      "x64/textures/skydome.ytd",
      /* текстуры частиц погоды */
      "x64/textures/fxweather.ytd",
    ],
    /* кадры погоды `w_*.xml`, модификаторы `timecycle_mods_N.xml`, глубина под водой и капли грозы, блики, снег и
       туман под водой */
    pattern:
      /^common\/data\/(timecycle\/(w_[a-z0-9_]+|timecycle_mods_\d+|underwater_deep|thunder_render_drop)\.xml|lensflare(_[a-z])?\.xml|levels\/gta5\/weather\/[a-z0-9_]+\.xml)$/,
    search: [
      "common/data/timecycle/",
      "common/data/lensflare",
      "common/data/levels/gta5/weather/",
    ],
  },
  {
    group: "weapons",
    functions: ["reticle", "ptfx"],
    /* оружейные meta: прицел по стволам (любой файл описаний оружия, `reticle-weapons.js`) и трассеры (`weapons.meta`, пары
       `dlc_patch/<пак>/…`); новые в `dlc_patch` — `Import` */
    pattern: /^(dlc_patch\/[^/]+\/)?common\/data\/ai\/[^/]*weapon[^/]*\.meta$/,
    search: ["common/data/ai/"],
  },
  {
    group: "vehicles",
    functions: ["wheel-smoke", "optimizer"],
    entries: [
      "common/data/effects/wheelfx.dat",
      "x64/data/effects/vfxvehicleinfo.ymt",
      "x64/data/carcols.ymt",
      "common/data/astral_vehicle_sirens.json",
    ],
    /* сирены по пакам */
    pattern: /^dlc_patch\/[^/]+\/common\/data\/carcols\.meta$/,
    search: ["common/data/carcols.meta"],
  },
  {
    group: "tattoos",
    functions: ["tattoo-paint"],
    pattern:
      /^(dlc_patch\/[^/]+\/)?common\/data\/effects\/peds\/[^/]+_overlays\.xml$/,
    search: ["_overlays.xml"],
  },
  {
    group: "effects",
    functions: [
      "ptfx",
      "lamp-studio",
      "wheel-smoke",
      "optimizer",
      "kill-effect",
      "tree-leaves",
    ],
    entries: [
      "common/data/effects/bloodfx.dat",
      "common/data/effects/ptxclipregions.dat",
      "common/data/effects/entityfx.dat",
      "common/data/effects/decals.dat",
      "common/data/effects/materialfx.dat",
      "common/data/effects/weaponfx.dat",
      "x64/textures/fxdecal.ytd",
      "x64/data/metadata/explosion.ymt",
      "x64/data/effects/vfxregioninfo.ymt",
      ...["ptfx", "ptfx_hi", "ptfx_lo"].map(
        (archive) => `x64/patch/data/effects/${archive}.rpf/core.ypt`,
      ),
    ],
  },
  {
    group: "water",
    functions: ["water"],
    entries: [
      "common/data/levels/gta5/water.xml",
      "common/data/levels/gta5/water_heistisland.xml",
    ],
    pattern:
      /^x64\/textures\/waterfog_txds(_dx)?\.rpf\/waterfog(_h4)?-\d+(-dx)?\.ytd$/,
    search: ["x64/textures/waterfog_txds"],
  },
  {
    group: "vegetation",
    functions: ["vegetation", "optimizer"],
    entries: [
      "common/data/materials/procedural.meta",
      "x64/models/plantsmgr.ydd",
    ],
  },
  {
    group: "lights",
    functions: ["lamp-studio"],
    /* дальние огни: пары `lodlights`/`distantlights` в update.rpf и в `dlc_patch/<пак>/` */
    pattern:
      /^(dlc_patch\/[^/]+\/)?x64\/levels\/gta5\/lodlights\.rpf\/[^/]+\.ymap$/,
    search: ["x64/levels/gta5/lodlights.rpf/"],
  },
  {
    group: "sound",
    functions: ["sound"],
    entries: [
      "x64/audio/config/sounds.dat54.rel",
      "x64/audio/config/categories.dat22.rel",
      "x64/audio/config/game.dat151.rel",
      "x64/audio/config/audioconfig.dat4.rel",
    ],
    /* свои метаданные звукового пакета (`astral_audio_sounds.dat54.rel`, `astral_audio_game.dat151.rel`, `local-sound-trust.js`) */
    pattern: /^x64\/audio\/astral_[^/]+$/,
    search: ["x64/audio/astral_"],
  },
  {
    group: "animations",
    functions: ["animations"],
    /* любая анимация игры (`animation-install.js` ищет словарь по имени) */
    pattern: /\.ycd$/,
    search: [".ycd"],
  },
  {
    group: "npc",
    functions: ["npc"],
    /* редактор NPC (`apps/desktop/src/npc/`, только альфа): целые вложенные архивы — модель в дополнении пака (`dlc_patch/<пак>/…`, пак парковщика и
       полицейской) и общий архив поз `clip_amb@.rpf` (`npc-models.js`: `overlayTarget`, `AMBIENT_CLIP_ARCHIVE`) */
    entries: [
      "dlc_patch/patchday3ng/x64/models/cdimages/patchday3ng.rpf",
      "dlc_patch/patchday4ng/x64/models/cdimages/patchday4ng.rpf",
      "x64/anim/ingame/clip_amb@.rpf",
    ],
  },
]);

const lower = (entry) =>
  String(entry || "")
    .replaceAll("\\", "/")
    .replace(/^update:\//i, "")
    .toLowerCase();

const EXACT = new Map();
for (const rule of RULES)
  for (const entry of rule.entries || [])
    if (!EXACT.has(entry)) EXACT.set(entry, rule.group);

/** Группа записи update.rpf, куда пишет функция Astral; путь, куда Astral не пишет, — `null`. Принимает и `update:/…`. */
export function astralWriteGroup(entry) {
  const key = lower(entry);
  if (!key || key.endsWith("/")) return null;
  const map = worldMapEntryGroup(key);
  if (map) return map;
  if (EXACT.has(key)) return EXACT.get(key);
  for (const rule of RULES) if (rule.pattern?.test(key)) return rule.group;
  return null;
}

/** Точные записи функций (без записей карты — их даёт её список). */
export const ASTRAL_WRITE_ENTRIES = Object.freeze([...EXACT.keys()]);

/** Подстроки пути для поиска помощника: им находятся записи по образцам (плитки, кадры погоды, оружейные meta…). */
export const ASTRAL_WRITE_SEARCH = Object.freeze([
  ...new Set(RULES.flatMap((rule) => rule.search || [])),
]);

/** Функции и их группы — для сторожа и отчётов. */
export const ASTRAL_WRITE_RULES = RULES;
