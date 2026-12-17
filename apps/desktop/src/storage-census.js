/* Обход мимо подмены asar: `app.old/resources/app.asar` — файл, а не папка; иначе Electron открывает архив прежней версии
   и держит его до выхода, и стереть `app.old` не может уже никто (`updates/plain-fs.js`). */
import { plainFs as fs } from "./updates/plain-fs.js";
import path from "node:path";
import { listBesideCopies } from "./restore-point-beside.js";

const words = (text) => text.split(" ");

export const STORAGE_KINDS = Object.freeze(
  Object.fromEntries(
    words(
      "downloads:A engineAssets:A vegetationContent:A rebuildCache:A workPackages:A derived:A chromiumCache:A updates:A mods:B works:W restorePoints:C copyStore:C original:C rebases:C dlc:C composites:C recipes:C patches:C originals:C other:C",
    ).map((pair) => pair.split(":")),
  ),
);

export const CHROMIUM_CACHE_DIRS = Object.freeze("Cache|Code Cache|GPUCache|DawnGraphiteCache|DawnWebGPUCache".split("|"));

// Если у файла несколько мест в Astral, он числится за видом, стоящим в списке раньше.
const KIND_PRIORITY = words(
  "original restorePoints copyStore rebases dlc composites recipes works mods patches originals other vegetationContent rebuildCache workPackages derived engineAssets downloads chromiumCache updates",
);

// Производные кэши, у которых единица вытеснения — первые три звена пути.
const DERIVED_CACHES = new Set(
  words(
    "weapon-icons part-geometry world-map-geometry world-map-tiles world-map-sessions clothing-index majestic-wiki pack-sources bootstrap loader-cache weapon-models combat-decals foreign-check cloud-hats workshop-textures shop-scenes world-place-scenes",
  ),
);

const ORIGINALS_SUFFIXES = words("-base -bases -originals");

// Разобранный путь: lower — звенья для сравнения, orig — те же звенья в исходном написании.
function reading(relative) {
  const orig = relative.split("/").filter(Boolean);
  const lower = orig.map((part) => part.toLowerCase());
  return { orig, lower, size: orig.length, head: (count) => orig.slice(0, count).join("/"), last: lower.at(-1) };
}

const verdict = (kind, unit) => ({ kind, unit: unit === undefined ? null : unit });

const nativeKind = (third, last) => {
  if (third === "chunks") return "copyStore";
  if (third !== "anchors") return "restorePoints";
  return last.endsWith(".rpf") ? "original" : "copyStore";
};

function payloadVerdict(third, view) {
  if (third === "_rpf-composites") return verdict("composites");
  if (/^[_@]/.test(third)) return verdict("other");
  return verdict(third.startsWith("local-") ? "works" : "mods", view.head(3));
}

function backupsRoot(view) {
  const [, area, third] = view.lower;
  switch (area) {
    case "native-rpf":
      return verdict(nativeKind(third, view.last));
    case "bases":
      if (view.lower.includes("update-rebases")) return verdict("rebases");
      return verdict(view.last.endsWith(".original.rpf") ? "original" : "dlc");
    /* Рецепты сборок «одной записи вместо двух» и закреплённые в них источники (`recipes/<цель>/sources`): нужны «Починить», уборка их не трогает. */
    case "recipes":
      return verdict("recipes");
    case "payloads":
      return view.size > 2 ? payloadVerdict(third, view) : null;
    default:
      return null;
  }
}

const RECOLOR_AREAS = [
  [(area) => area === "content" || area.startsWith("build-index"), (view) => verdict("vegetationContent", view.head(3) + "/content")],
  [(area) => area === "cache", (view) => verdict("rebuildCache", view.head(4))],
  [(area, view) => area === "packages" && view.size > 5, (view) => verdict("workPackages", view.head(5))],
];

function recolorSet(view) {
  if (view.lower[1] !== "recolor" || view.size <= 3) return null;
  const area = view.lower[3];
  const rule = RECOLOR_AREAS.find(([matches]) => matches(area, view));
  return rule ? rule[1](view) : null;
}

function packagesFolder(view) {
  const at = view.lower.findIndex((part, index) => index > 1 && part === "packages");
  if (at < 0) return null;
  const clothing = view.lower[1] === "clothing-replacements";
  const depth = at + (clothing ? 3 : 2);
  const complete = view.size > depth && (!clothing || view.lower[at + 2] === "payload");
  if (complete) return verdict("workPackages", view.head(depth));
  return clothing ? verdict("other") : null;
}

function namedWorkFolder(view) {
  if (!view.lower[1].endsWith("-work")) return null;
  return view.size > 3 ? verdict("workPackages", view.head(3)) : null;
}

// Глубина единицы вытеснения по первому звену; 0 — правило не сработало.
const DERIVED_AREAS = new Map([
  ["optimization", (third) => ((third ?? "").startsWith("texture-levels") ? 4 : 0)],
  [
    "arena-editor",
    (third, fourth) => {
      if (third === "hall-models") return 4;
      return third === "mod-hall" && (fourth === "hall-models" || fourth === "majestic-halls") ? 5 : 0;
    },
  ],
  ["mega-mall-editor", (third) => (third === "section-models" || third === "building-models" ? 4 : 0)],
  ["sound-studio", (third) => (words("banks vanilla-banks audio-meta").includes(third) ? 5 : 0)],
  ["clothing-models", (third, fourth, size) => (third !== "catalog" && size > 3 ? 3 : 0)],
]);

function derivedFolder(view) {
  const [, area, third, fourth] = view.lower;
  const measure = DERIVED_AREAS.get(area);
  const depth = (measure ? measure(third, fourth, view.size) : 0) || (DERIVED_CACHES.has(area) ? 3 : 0);
  return depth ? verdict("derived", view.head(depth)) : null;
}

function suffixedFolder(view) {
  const area = view.lower[1];
  const kinds = [
    ["patches", area.endsWith("-patches")],
    ["originals", ORIGINALS_SUFFIXES.some((suffix) => area.endsWith(suffix)) || area === "sky-textures"],
  ];
  const hit = kinds.find(([, matched]) => matched);
  return hit ? verdict(hit[0]) : null;
}

// Правила для путей внутри backups/, первое сработавшее побеждает.
const inBackups = (view) =>
  backupsRoot(view) ??
  recolorSet(view) ??
  packagesFolder(view) ??
  namedWorkFolder(view) ??
  derivedFolder(view) ??
  suffixedFolder(view) ??
  verdict("other");

export function classify(relative) {
  const view = reading(relative);
  const top = view.lower[0];
  switch (top) {
    case "downloads":
      return verdict("downloads", view.head(3));
    case "engine-assets":
      return verdict("engineAssets", relative);
    case "backups":
      return view.size < 2 ? verdict("other") : inBackups(view);
    default:
      return verdict("other");
  }
}

/*
 * Сколько `stat` и чтений папок идёт одновременно (16.12.2026, «очень долго грузит хранилище»). Прежде обход ждал каждый
 * `stat` по одному: на кэше в десятки тысяч файлов под антивирусом это десятки секунд (73,8 с на шаге «бюджет хранилища»
 * в журнале альфы 163). Чтобы не занять поток чтения диска целиком — потолок, а не «сколько получится»: остальным
 * (движку, окну) остаётся очередь пула.
 */
export const STAT_PARALLEL = 12;

// Окно в `parallel` одновременных работ: следующая ждёт, пока освободится место.
function createGate(limit) {
  let active = 0;
  const queue = [];
  const release = () => {
    const next = queue.shift();
    if (next) next();
    else active -= 1;
  };
  return function run(work) {
    return new Promise((resolve, reject) => {
      const start = () => work().then(resolve, reject).finally(release);
      if (active < limit) {
        active += 1;
        start();
      } else {
        queue.push(start);
      }
    });
  };
}

/*
 * Обход: папки и файлы читаются вперемешку в пределах `parallel` одновременных обращений к диску. Порядок вызовов `onFile`
 * от прежнего (по папке, потом вглубь) отличается — итог от порядка не зависит (`createLedger`: ничья между местами
 * решается по пути, а не по порядку прихода).
 */
async function walkFiles(root, onFile, parallel = STAT_PARALLEL) {
  const gate = createGate(Math.max(1, Number(parallel) || 1));
  const statOne = async (full) => {
    try {
      return await fs.stat(full, { bigint: true });
    } catch {
      return null;
    }
  };
  const visit = async (dir, trail) => {
    let entries;
    try {
      entries = await gate(() => fs.readdir(dir, { withFileTypes: true }));
    } catch {
      return;
    }
    const jobs = [];
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        jobs.push(visit(path.join(dir, entry.name), [...trail, entry.name]));
        continue;
      }
      if (!entry.isFile()) continue;
      jobs.push(
        gate(() => statOne(path.join(dir, entry.name))).then((info) => {
          if (info !== null) onFile({ trail: [...trail, entry.name], info });
        }),
      );
    }
    await Promise.all(jobs);
  };
  await visit(root, []);
}

// Учёт файлов по паре «устройство:номер»: одна и та же жёсткая ссылка не считается дважды.
function createLedger() {
  const files = new Map();

  const add = (info, place) => {
    const key = [info.dev, info.ino].map(String).join(":");
    const touched = Math.max(Number(info.mtimeMs), Number(info.atimeMs));
    const known = files.get(key);
    if (known) {
      known.places.push(place);
      known.lastUsed = Math.max(known.lastUsed, touched);
    } else {
      files.set(key, { size: Number(info.size), links: Number(info.nlink), places: [place], lastUsed: touched });
    }
  };

  const rank = (place) => KIND_PRIORITY.indexOf(place.kind);
  // Ничья по виду решается по пути единицы: ответ не зависит от того, в каком порядке диск отдал файлы.
  const better = (place, best) => {
    const gap = rank(place) - rank(best);
    return gap === 0 ? String(place.unit ?? "") < String(best.unit ?? "") : gap < 0;
  };
  const unitOf = (units, main, file) => {
    if (!units.has(main.unit)) {
      units.set(main.unit, {
        kind: main.kind,
        path: main.unit,
        bytes: 0,
        freeable: 0,
        files: 0,
        shared: 0,
        entangled: 0,
        lastUsed: file.lastUsed,
      });
    }
    return units.get(main.unit);
  };

  /*
   * Единица «запутана», если у какого-то её файла есть место за её пределами (другой вид или другая единица): снять
   * единицу целиком значит не только освободить место, но и сменить хозяина у файла. Пока запутанных нет, снятие единицы
   * считается из её же цифр без нового обхода (`storage-usage.js`).
   */
  const entangle = (file, units) => {
    const inside = new Map();
    for (const place of file.places) {
      if (place.unit) inside.set(place.unit, (inside.get(place.unit) || 0) + 1);
    }
    for (const [unitPath, count] of inside) {
      if (file.places.length > count && units.has(unitPath)) units.get(unitPath).entangled += 1;
    }
  };

  const report = () => {
    const all = [...files.values()];
    const sharedFiles = all.filter((file) => file.links > file.places.length);
    const owned = all.filter((file) => !(file.links > file.places.length));
    const kinds = Object.fromEntries(Object.keys(STORAGE_KINDS).map((kind) => [kind, { bytes: 0, freeable: 0, files: 0 }]));
    const units = new Map();
    const mainOf = (file) => file.places.reduce((best, place) => (better(place, best) ? place : best));

    owned.forEach((file) => {
      const main = mainOf(file);
      const alone = file.places.every((place) => place.kind === main.kind && place.unit === main.unit);
      const stat = kinds[main.kind];
      stat.bytes += file.size;
      stat.files += 1;
      if (alone) stat.freeable += file.size;
      if (!main.unit) return;
      const unit = unitOf(units, main, file);
      unit.bytes += file.size;
      unit.files += 1;
      if (alone) unit.freeable += file.size;
      unit.lastUsed = Math.max(unit.lastUsed, file.lastUsed);
    });
    // Файлы, которые делят ссылку с игрой: у единицы они свои, пока все их места внутри неё.
    sharedFiles.forEach((file) => {
      const main = mainOf(file);
      const alone = file.places.every((place) => place.kind === main.kind && place.unit === main.unit);
      if (main.unit && alone && units.has(main.unit)) units.get(main.unit).shared += file.size;
    });
    all.forEach((file) => entangle(file, units));

    return {
      bytes: owned.reduce((total, file) => total + file.size, 0),
      sharedWithGame: sharedFiles.reduce((total, file) => total + file.size, 0),
      kinds,
      units: [...units.values()].sort((a, b) => a.lastUsed - b.lastUsed || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
    };
  };

  return { add, report };
}

export async function censusAstral(options) {
  const { cacheRoot } = options;
  const pointsFolder = options.pointsFolder === undefined ? null : options.pointsFolder;
  const userDataRoot = options.userDataRoot === undefined ? null : options.userDataRoot;
  const updates = options.updates === undefined ? null : options.updates;
  const ledger = createLedger();
  const root = path.resolve(cacheRoot);
  const parallel = options.parallel === undefined ? STAT_PARALLEL : options.parallel;

  const inCache = ({ trail, info }) => {
    const { kind, unit } = classify(trail.join("/"));
    ledger.add(info, { kind, unit: unit && path.join(root, ...unit.split("/")) });
  };
  await walkFiles(root, inCache, parallel);

  const outside = pointsFolder ? path.relative(root, path.resolve(pointsFolder)).startsWith("..") : false;
  if (outside) {
    await walkFiles(
      path.resolve(pointsFolder),
      ({ trail, info }) => {
        const { kind } = classify("backups/native-rpf/" + trail.join("/"));
        ledger.add(info, { kind, unit: null });
      },
      parallel,
    );
  }

  // «До» рядом с живым архивом (установка из операций на другом томе, `restore-point-beside.js`): файл Astral в папке игры,
  // место точки отката. Номер файла тот же, что у ссылки в кэше, если она есть, — один файл считается один раз.
  const pointsHome = pointsFolder ? path.resolve(pointsFolder) : path.join(root, "backups", "native-rpf");
  for (const { file } of await listBesideCopies(path.join(pointsHome, "restore-points"))) {
    try {
      ledger.add(await fs.stat(file, { bigint: true }), { kind: "restorePoints", unit: null });
    } catch {
      // файл ушёл, пока считали, — его и нет
    }
  }

  // Папки, которые считаются целиком одной единицей: кэш Chromium, затем устаревшие обновления.
  // Каждая следующая папка определяется после обхода предыдущей.
  const wholeFolder = (kind, dir) => walkFiles(dir, ({ info }) => ledger.add(info, { kind, unit: dir }), parallel);
  if (userDataRoot) {
    for (const name of CHROMIUM_CACHE_DIRS) await wholeFolder("chromiumCache", path.join(userDataRoot, name));
  }
  for (const dir of [...(updates?.stale || [])]) await wholeFolder("updates", dir);
  if (updates?.appOld) await wholeFolder("updates", updates.appOld);

  return ledger.report();
}
