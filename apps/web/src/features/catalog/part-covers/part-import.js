// Реестр видов части редукса и разбор её файлов в обложку и работу мастерской.
import { tr } from "../../../locales/ui.js";
import { partKindOf } from "../pack-contents.js";

/* ---------- реестр: вид → шаблон имени файла целиком (регистр не важен) ----------
   Литералы дословно совпадают с белым списком Desktop: тест сравнивает String(шаблон). */

const RETICLE_FILE = /^hud_reticle\.gfx$/i;

const NAME_PATTERNS = [
  /* `weather.xml` части — наборы облаков по погодам для кадра квартала (`cloudSourcesOf`); ветки разбора ниже берут файлы по своим именам и его не читают. */
  ["timecycle", /^(w_[a-z0-9_]+\.xml|clouds\.xml|cloudkeyframes\.xml|weather\.xml|timecycle_mods_\d+\.xml|visualsettings\.dat)$/i],
  ["kill-effects", /^(timecycle_mods_\d+\.xml|visualsettings\.dat)$/i],
  ["minimap", /^minimap\.gfx$/i],
  /* Нетронутые файлы автора («большой режим» установки работы из части): редактор их не читает. */
  ["minimap-author", /^(minimap\.ytd|int[0-9a-z_]+\.gfx)$/i],
  ["timecycle-author", /^(timecycle_mods_\d+\.xml|visualsettings\.dat)$/i],
  ["crosshair", RETICLE_FILE],
  ["sniper-crosshair", RETICLE_FILE],
  ["large-map", /^minimap(_sea)?_\d+_\d+\.ytd$/i],
  ["water", /^water\.xml$/i],
  ["weather", /^weather\.xml$/i],
  ["clouds", /^(clouds|cloudkeyframes)\.xml$/i],
  ["minimap-position", /^frontend\.xml$/i],
  ["blood-routing", /^(bloodfx\.dat|bloodfx-routing\.json|bloodfx-base\.dat)$/i],
  ["screen", /^graphics\.ytd$/i],
  /* Картинка следа трассера (живой предпросмотр на петле читает только её и код работы; ядро `core.ypt` у обложки своё и сюда не входит). Разбора у вида нет. */
  ["tracers", /^(tracer\.dds|tracer-work\.code|ptfx_bullet_tr?acer[a-z0-9_]*\.dds)$/i],
  ["weapon-sounds", /^[a-z0-9_]+\.awc$/i],
  ["arena-blank", /\.(ydr|yft|ydd)$/i],
  [
    "climbing",
    /^(([a-z0-9]+[_-])*(arrow|stay|jump|firstpov|thirdpov|rightclick|car|teamneed|hit|q)|spex1|spex3|spex4|spexh|spexpov3|spexq|spexrgcl|spexst)\.ydr$/i,
  ],
];

export const PART_FILES = Object.freeze(Object.fromEntries(NAME_PATTERNS));

// Виды, которые мастерская открывает; у остальных только рисунок.
const EDITABLE_LIST =
  "timecycle kill-effects minimap water weather clouds screen crosshair sniper-crosshair minimap-position blood-routing weapon-sounds climbing";
export const EDITABLE_PART_KINDS = Object.freeze(new Set(EDITABLE_LIST.split(" ")));

// Правка оптимизации редукса сама называет вид файлов, но только из этого набора; иначе вид даёт слот.
const TWEAK_KINDS = new Set("weather clouds screen".split(" "));

// Вид ищется оператором in: имя слота из прототипа объекта возвращается как есть.
export const partFilesKind = (mod) => {
  const tweak = mod?.domain?.optimization?.kind;
  const kind = TWEAK_KINDS.has(tweak) ? tweak : partKindOf(mod);
  return kind in PART_FILES ? kind : "";
};

/* ---------- тяжёлые соседи: подключаются в момент нужной ветки ---------- */

const loadable = {
  killEffects: () => import("@modovik/kill-effects"),
  timecycle: () => import("@modovik/timecycle"),
  bloodImport: () => import("@modovik/ptfx-studio/mod-import.js"),
  bloodCover: () => import("@modovik/ptfx-studio/blood-cover-pick.js"),
  ptfxBase: () => import("../../../components/desktop/workshop/ptfx/ptfx-base-store.js"),
  minimapContract: () => import("@modovik/minimap-contract"),
  minimapLayout: () => import("../../../components/desktop/workshop/minimap-layout.js"),
  modReticle: () => import("@modovik/reticle-pack/mod-reticle"),
  gfxPlayer: () => import("@modovik/gfx/player"),
  cloudSky: () => import("./cloud-sky-project.js"),
  climb: () => import("./climb-part.js"),
  assets: () => import("./part-assets.js"),
  soundKit: () => import("./sound-kit-part.js"),
  minimapGfx: () => import("./minimap-gfx.js"),
  waterXml: () => import("./water-xml.js"),
};

/* ---------- помощники: файлы, ответы, попытки ---------- */

const utf8 = new TextDecoder();
const fileName = (file) => String(file?.name ?? "");
const asText = (bytes) => (typeof bytes === "string" ? bytes : utf8.decode(bytes));
const asTextFiles = (files) => files.map((file) => ({ name: fileName(file), text: asText(file.bytes) }));

// sha256 байтов файла строкой из 64 шестнадцатеричных знаков (тот же отпечаток сверяет главный процесс).
const sha256Hex = async (bytes) => {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", view));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

// Ответ — обложка, работа и, у отказов, пояснения; ключи идут в таком порядке.
const pack = (cover, work, rest) => ({ cover, work, ...rest });
const job = (kind, fields) => ({ kind, ...fields });
const slotCover = (slotId, project) => ({ slotId, state: JSON.stringify(project) });
const picture = (image, fit) => ({ image, fit });

// Выполняет шаг и возвращает [удалось, результат или ошибка].
const attempt = (step) => {
  try {
    return [true, step()];
  } catch (error) {
    return [false, error];
  }
};

const killProjectOf = async (files, name) => {
  const { importKillEffectFromMod } = await loadable.killEffects();
  const got = importKillEffectFromMod(asTextFiles(files), { name });
  return got && !got.empty ? got.project : null;
};

// Небо из файлов плюс сведения о том, что осталось файлами; extras дописывает поля работы.
const skyOf = (importer, extras) => async ({ files, name }) => {
  const sky = await loadable.timecycle();
  const got = sky[importer](asTextFiles(files), { name });
  return got ? pack(slotCover("timecycle", got.project), job("sky", { project: got.project, ...extras(got) })) : null;
};

// Цифры HP и брони прячутся в копии: проект соседа остаётся как прочитан.
const withoutDigits = (project) => {
  const minimap = project.modules.minimap;
  const widgets = minimap.layout.widgets;
  const hide = (key) => [key, { ...widgets[key], visible: false }];
  const layout = { ...minimap.layout, widgets: { ...widgets, ...Object.fromEntries(["healthNumber", "armorNumber"].map(hide)) } };
  return { ...project, modules: { ...project.modules, minimap: { ...minimap, layout } } };
};

const isBloodBase = (file) => fileName(file).toLowerCase() === "bloodfx-base.dat";

/* Известные штатные `bloodfx.dat` (sha256 файла из update.rpf): Legacy 1.0.3889. Незнакомый файл игры — чужие правки или новая сборка. */
const STOCK_BLOODFX = new Set(["9c728db91c01a95188faf03bba6d837669022a143c819d2ba54fd8d49fcc1827"]);

/* Текст штатной базы: из файла-базы, а без него — из хранилища мастерской (отказ хранилища не страшен). С `stockOnly` файл игры берётся, только когда он штатный:
   с чужими правками ответ `""`, и разбор идёт против эталона Astral. */
const bloodBaseText = async (baseFile, stockOnly = false) => {
  const own = baseFile ? asText(baseFile.bytes) : "";
  if (own) return own;
  const { loadPtfxBase } = await loadable.ptfxBase();
  let loaded = null;
  try {
    loaded = await loadPtfxBase();
  } catch {
    loaded = null;
  }
  const game = loaded?.base?.bloodfx || "";
  if (!game || !stockOnly) return game;
  return STOCK_BLOODFX.has(await sha256Hex(new TextEncoder().encode(game))) ? game : "";
};

/* ---------- ветки по видам ---------- */

const BRANCHES = {
  async timecycle({ files, name }) {
    const skyFiles = files.filter((file) => fileName(file).toLowerCase().startsWith("w_"));
    if (skyFiles.length) {
      /* Небо части — погода автора и его облака (`clouds.xml`, `cloudkeyframes.xml` лежат в самой части): тот же помощник, что у части «Облака». */
      const { skyProjectOf } = await loadable.cloudSky();
      const own = skyProjectOf(files, name);
      if (own.sky && own.project) return pack(slotCover("timecycle", own.project), job("sky", { project: own.project }));
    }
    const project = await killProjectOf(files, name);
    if (!project) return null;
    const { createProject } = await loadable.timecycle();
    // Обложка — раздел неба с пустым проектом: часть называется «Таймцикл», а не вспышкой убийства.
    return pack(slotCover("timecycle", createProject(name || tr("Таймцикл"))), job("kill", { project }));
  },

  async "kill-effects"({ files, name }) {
    const project = await killProjectOf(files, name);
    return project ? pack(slotCover("kill-effects", project), job("kill", { project })) : null;
  },

  async climbing({ files }) {
    const { climbingFrom } = await loadable.climb();
    return climbingFrom(files);
  },

  weather: skyOf("importWeatherFromMod", (got) => ({ weather: { lost: got.lost, clouds: got.clouds } })),
  clouds: skyOf("importCloudsFromMod", (got) => ({ clouds: { lost: got.lost, settings: got.settings } })),

  async "minimap-position"({ files, name, still }) {
    const contract = await loadable.minimapContract();
    const entries = contract.readMinimapFrontend(asText(files[0].bytes));
    const found = contract.minimapPlacementFromFrontend(entries);
    /* Печь (`still`) снимает и файл, который карту не двигает: кадр экрана честно показывает штатное место и размер, а работы мастерской из него нет. */
    if (!found || (!found.moved && !still)) return null;
    const layouts = await loadable.minimapLayout();
    const base = layouts.normalizeMinimapLayout(layouts.createDefaultMinimapLayout());
    const project = {
      name: name || "Мини-карта",
      enabledModules: ["minimap"],
      modules: { minimap: { ...base, layout: { ...base.layout, map: found.placement } } },
    };
    /* Печь рисует обложку экраном игры с картой на её месте (`minimap-screen-cover.js`): `screen` — место записи `minimap` автора в долях экрана.
       Плитка в приложении (`PartCover`) по-прежнему рисует слот мини-карты. */
    const screen = contract.gameEntryRect(entries.minimap);
    return pack({ ...slotCover("minimap", project), screen }, found.moved ? job("minimap", { project, position: { differs: found.differs } }) : null);
  },

  async "blood-routing"({ files, name, stockBlood }) {
    const patchFile = files.find((file) => !isBloodBase(file));
    if (!patchFile) return null;
    const [parsed, patch] = attempt(() => JSON.parse(asText(patchFile.bytes)));
    if (!parsed) return null;
    const baseText = await bloodBaseText(files.find(isBloodBase), stockBlood);
    const { impactFromBloodRouting } = await loadable.bloodImport();
    const [computed, got] = attempt(() => impactFromBloodRouting(patch, { name, baseText }));
    if (!computed || !got) return null;
    if (got.project) {
      /* Обложке — проект с запасным выбором для пустых зон (своя частица автора у ходового оружия, `blood-cover-pick.js`); мастерской — проект импорта как есть. */
      const { bloodCoverProject } = await loadable.bloodCover();
      const cover = bloodCoverProject(got.project, patch, { baseText });
      return pack(slotCover("hit-effects", cover), job("impact", { project: got.project, exact: got.exact, lost: got.lost }));
    }
    return pack(null, null, { refused: "blood", rules: got.unknownRules || [], lost: got.lost || [] });
  },

  async screen({ files }) {
    const { damageOverlayPng } = await loadable.assets();
    const png = damageOverlayPng(files[0].bytes);
    return png ? pack(picture(png, "contain"), job("screen-hits", { picture: png })) : null;
  },

  async "weapon-sounds"({ files, sound }) {
    const { soundKitFromBanks } = await loadable.soundKit();
    const { weapons, lost } = await soundKitFromBanks(files, sound);
    return weapons.length ? pack(null, job("sound-kit", { weapons, lost })) : pack(null, null, { refused: "sounds", lost });
  },

  async minimap({ files, name, palette, state, hud }) {
    const { minimapProjectFromGfx } = await loadable.minimapGfx();
    const gfx = files[0].bytes;
    const { project, inspected, look } = minimapProjectFromGfx(gfx, { name, palette, state, hud });
    // Полосы рисуются так, как лежат в файле; без цвета полос цифры из файла не прочитать — прячем их.
    const drawn = look ? { ...project, minimapLook: look } : withoutDigits(project);
    return pack({ ...slotCover("minimap", drawn), gfx }, job("minimap", { project, lost: inspected.lost }));
  },

  async water({ files, name }) {
    const { waterFromXml } = await loadable.waterXml();
    const got = waterFromXml(asText(files[0].bytes), { name });
    if (!got) return null;
    const cover = slotCover("water", got.project);
    if (got.same) return pack(cover, null, { refused: "same" });
    return pack(cover, job("recolor", { recolorKind: "water", project: got.project, lost: got.lost }));
  },

  // Кадр и работа независимы: файл без оптики не рисуется обложкой, а обычный прицел редактор откроет всё равно.
  async crosshair({ files, name }) {
    const { readModReticle } = await loadable.modReticle();
    const { partReticleCoverPng } = await loadable.assets();
    const bytes = files[0].bytes;
    const [readable, outcome] = attempt(() => {
      const read = readModReticle(bytes);
      const project = { name, enabledModules: ["crosshair"], modules: { crosshair: read.config } };
      return read.recognised ? job("reticle", { project, exact: read.exact, lost: read.lost }) : null;
    });
    const work = readable ? outcome : null;
    const [drawn, image] = attempt(() => partReticleCoverPng(bytes));
    if (!drawn && !work) throw image;
    return pack(drawn ? picture(image, "cover") : null, work);
  },

  /* Снайперская часть — только у мода со своей оптикой (определитель `hasOwnSniperReticle`, `docs/reticle-gfx-live.md`): у остальных
     кадры оптики как в игре, и часть отвечает «как в игре». Работа — прицел, чья оптика — кадры автора: модуль снайперки несёт ссылку
     на файл (`authorFile`, здесь sha256; часть и версию пакета дописывает `part-workshop.js`), сам файл установке читает главный
     процесс (`apps/desktop/src/reticle-sniper-author.js`) и переносит его оптику в собранный прицел. Определитель не прочитал файл —
     работы нет: ставить оптику, про которую не знаем, своя ли она, нельзя. */
  async "sniper-crosshair"({ files, name }) {
    const { reticleCoverPng } = await loadable.assets();
    const { hasOwnSniperReticle } = await loadable.gfxPlayer();
    const bytes = files[0].bytes;
    const [read, own] = attempt(() => hasOwnSniperReticle(bytes));
    const cover = picture(reticleCoverPng(bytes), "cover");
    if (read && own === false) return pack(cover, null, { refused: "same-scope" });
    if (!read || own !== true) return pack(cover, null);
    const authorFile = { sha256: await sha256Hex(bytes) };
    const project = { name, enabledModules: ["sniper-scope"], modules: { "sniper-scope": { authorFile } } };
    return pack(cover, job("reticle", { project, sniperAuthor: true }));
  },

  async "large-map"({ files }) {
    const { mapMosaicPng } = await loadable.assets();
    const mosaic = mapMosaicPng(files);
    return mosaic ? pack(picture(mosaic.png, "contain"), null) : null;
  },
};

/* ---------- вход ---------- */

/* Виды, чья обложка — готовая плитка мастерской, а не рисунок по файлам части: файлов для неё не нужно (МСЛ-зоны редукса — у всех авторов одни и те же
   зоны, владелец 12.11.2026). В `PART_FILES` их нет нарочно: по нему окно решает, качать ли файлы части ради живой плитки. */
const WORKSHOP_TILE_KINDS = new Set(["msl-zones"]);

export const importPart = async (kind, files = [], options = {}) => {
  const { name = "", sound = null, palette = "game", state = null, still = false, hud = null, stockBlood = false } = options;
  if (WORKSHOP_TILE_KINDS.has(kind)) return pack(slotCover(kind, null), null);
  const pattern = PART_FILES[kind];
  if (!pattern) return null;
  const mine = files.filter((file) => pattern.test(fileName(file)));
  const branch = mine.length ? BRANCHES[kind] : null;
  return branch ? branch({ files: mine, name, sound, palette, state, still, hud, stockBlood }) : null;
};
