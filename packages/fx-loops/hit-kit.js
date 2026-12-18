/*
 * Набор «ядер попаданий» (12.12.2026): что у части «Эффекты (попадания)» редукса на самом деле играет ядро автора. Жалоба владельца 12.12: у NICK REDUX V4
 * живая петля рисовала штатную комикс-звезду Rockstar (`muz_clown`), а у автора в ядре эти листы — пустышки, и видимое попадание — его `exp_grd_grenade_lod`.
 * Ядро (10 МБ ×3, разбор только движком) окну недоступно, поэтому его разбирает сборка редукса (разбор — `authorHitShot` печи обложек),
 * а окно получает готовый кит — те же файлы, что печь отдаёт кадру «Эффектов (ядро)» (`core-cover.js: coreCardOf`):
 *
 *   core-merge.json      — `{ strategy: "author-hit-v1", merge: { rule, silent?, blank?, routed, shot, stockSheets? } }`: какое правило играет и какие пустые;
 *                          `side: "exit"` — правило стоит только на выходе пули; `exit` — имя правила на выходе, когда у автора есть и видимый вход;
 *                          `stockSheets` —`{ лист автора: лист игры }`: автор положил копию листа игры под своим именем, картинку окно берёт у игрока
 *   own-export.json      — выгрузка правила автора: эффекты, излучатели, частицы (и правила выстрела автора)
 *   clip-grids.json      — сетки кадров его листов (`ptxclipregions.dat`)
 *   sheet-<лист>.dds     — только листы, что у автора НЕ как в игре (совпавшие с игрой окно берёт из базы игрока; пустышки 4×4 — крошечные)
 *
 * Набор лежит на CDN папкой `sha256/<SET>/` (как петли, `docs/fx-loops.md`): `manifest.json` и файлы `<id>/<имя>`; SET — sha256 манифеста, константа в коде
 * (`apps/api/src/fx-hit-kits-set.js`) или поле `set` дескриптора. В записи части (`domain.hitKit`) — только дескриптор: id кита, sha256 его описи
 * (`hitKitDigest`) и, у частей новее набора сборки, SET их собственного набора.
 * Пакет чистый: ни DOM, ни Node.
 */

export const HIT_KIT_SCHEMA = 1;
export const HIT_KIT_ID = /^[a-z0-9][a-z0-9-]{2,95}$/;
export const HIT_KIT_FILE = /^(core-merge\.json|own-export\.json|clip-grids\.json|sheet-[A-Za-z0-9_.-]{1,96}\.dds)$/;
export const HIT_KIT_MANIFEST = "manifest.json";
/* Потолок одного файла и всего кита: печь снимает до 12 МБ листов (`AUTHOR_SHEET_BYTES`), выгрузка правил — сотни КБ. */
export const HIT_KIT_FILE_MAX_BYTES = 16 * 1024 * 1024;
export const HIT_KIT_MAX_BYTES = 24 * 1024 * 1024;
export const HIT_KIT_MAX_FILES = 24;
const HEX = /^[0-9a-f]{64}$/;

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export class HitKitError extends Error {
  constructor(what, problems = []) {
    super(`${what}: ${problems.join("; ") || "не сошлось"}`);
    this.name = "HitKitError";
    this.problems = problems;
  }
}

const DESCRIPTOR_KEYS = new Set(["id", "sha256", "set"]);
const isHex = (value) => typeof value === "string" && HEX.test(value);

/**
 * Дескриптор в записи части (`domain.hitKit`) или `null`: `{ id, sha256 }` — кит набора этой сборки (`fx-hit-kits-set.js`), `{ id, sha256, set }` — кит
 * своего набора на CDN (`sha256/<set>/`). Второй вид (16.12.2026) нужен новым редуксам: их кит делает станция, а константа сборки о нём знать не может —
 * у TEIKO V2 окно попаданий было чёрным, пока набор жил только в коде. Лишних ключей нет.
 */
export function hitKitDescriptor(value) {
  if (!isObject(value) || !Object.keys(value).every((key) => DESCRIPTOR_KEYS.has(key))) return null;
  if (typeof value.id !== "string" || !HIT_KIT_ID.test(value.id) || !isHex(value.sha256)) return null;
  if (value.set === undefined) return { id: value.id, sha256: value.sha256 };
  return isHex(value.set) ? { id: value.id, sha256: value.sha256, set: value.set } : null;
}

/** Опись кита одной строкой: `имя:sha256:размер` по возрастанию имени. Её хэш — `sha256` дескриптора. */
export const hitKitInventory = (files) =>
  Object.keys(files)
    .sort()
    .map((name) => `${name}:${files[name].sha256}:${files[name].bytes}`)
    .join("\n");

/** Хэш описи (`sha256Hex` — синхронная или асинхронная функция среды: Node, браузер). */
export const hitKitDigest = (files, sha256Hex) => sha256Hex(hitKitInventory(files));

function problemsOfKit(kit, index) {
  const at = `kits[${index}]`;
  if (!isObject(kit)) return [`${at}: не объект`];
  const out = [];
  if (typeof kit.id !== "string" || !HIT_KIT_ID.test(kit.id)) out.push(`${at}.id: не имя кита`);
  if (typeof kit.sha256 !== "string" || !HEX.test(kit.sha256)) out.push(`${at}.sha256: не sha256`);
  if (!isObject(kit.files) || !Object.keys(kit.files).length) return [...out, `${at}.files: пусто`];
  const names = Object.keys(kit.files);
  if (names.length > HIT_KIT_MAX_FILES) out.push(`${at}.files: больше ${HIT_KIT_MAX_FILES}`);
  if (!names.includes("core-merge.json")) out.push(`${at}.files: нет core-merge.json`);
  let total = 0;
  for (const name of names) {
    const file = kit.files[name];
    if (!HIT_KIT_FILE.test(name)) out.push(`${at}.files.${name}: имя вне списка`);
    else if (!isObject(file) || !Number.isInteger(file.bytes) || file.bytes < 0 || file.bytes > HIT_KIT_FILE_MAX_BYTES || typeof file.sha256 !== "string" || !HEX.test(file.sha256))
      out.push(`${at}.files.${name}: размер или sha256`);
    else total += file.bytes;
  }
  if (total > HIT_KIT_MAX_BYTES) out.push(`${at}: больше ${HIT_KIT_MAX_BYTES} байт`);
  return out;
}

/** Разбор `manifest.json` набора: `{ schema, kits: [{ id, sha256, files: { имя: { bytes, sha256 } } }] }`; не сошлось — `HitKitError`. */
export function parseHitKitManifest(source) {
  let manifest;
  try {
    manifest = typeof source === "string" ? JSON.parse(source) : source;
  } catch {
    throw new HitKitError("manifest.json", ["не JSON"]);
  }
  if (!isObject(manifest) || manifest.schema !== HIT_KIT_SCHEMA || !Array.isArray(manifest.kits)) throw new HitKitError("manifest.json", ["не набор китов схемы 1"]);
  const problems = manifest.kits.flatMap(problemsOfKit);
  const ids = manifest.kits.map((kit) => kit?.id);
  if (new Set(ids).size !== ids.length) problems.push("kits: повтор id");
  if (problems.length) throw new HitKitError("manifest.json", problems);
  return manifest;
}

/** Путь файла кита внутри папки набора (и на CDN после `sha256/<SET>/`). */
export const hitKitPath = (id, name) => `${id}/${name}`;
