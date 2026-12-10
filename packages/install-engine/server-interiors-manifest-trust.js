import { createHash } from "node:crypto";

/*
 * «Интерьеры серверов» (27.11.2026, только Astral Alpha и dev) — правки интерьера Majestic, GTA 5 RP или Nova RP,
 * записанные ИЗМЕНЁННЫМИ КОПИЯМИ собственных файлов сервера под теми же именами в контейнер слоя Astral в `update.rpf`.
 *
 * Чужих байт в поставке Astral нет: копии собираются на ПК игрока из папки с файлами сервера (сборщик —
 * `apps/desktop/src/server-interiors/install.js`). Здесь — только то, что вправе записать движок.
 *
 * Форма доверия — по образцу `project-interiors-manifest-trust.js`, но уже: интерьер сервера не ставится «с нуля»
 * (карт, `_manifest.ymf` и коллизий здесь нет — сервер ставит их сам), пишутся только правленые листы, модели и типы.
 *
 *   1. запись пишется только в контейнер `x64/astral/astral_srv_<номер>.rpf` ТОГО ЖЕ интерьера, чей номер записан
 *      в манифесте — больше никуда: ни в чужой контейнер, ни в `dlcpacks`, ни в корень игры;
 *   2. имена — строчными, без вложенных папок, из закрытого набора расширений: листы `ytd`, модели `ydr`/`ydd`/`yft`
 *      и типы `ytyp`. Исполняемых файлов, карт, манифестов, клипов и коллизий здесь быть не может;
 *   3. имена файлов каждого интерьера записаны в манифесте поимённо (`serverInteriors.interiors[].names`): файл, чьего
 *      имени в описи интерьера нет, манифест не пройдёт. А сборщик берёт имена только из набора файлов этого
 *      интерьера (пака сервера);
 *   4. имя файла встречается во всех интерьерах манифеста один раз: два интерьера с одной моделью перекрыли бы друг
 *      друга в игре;
 *   5. опись связана с id и версией хэшем содержимого: подделать имя, размер или байты, не сменив id пакета, нельзя.
 *
 * Что имя не совпадает с файлом самой игры, этот модуль знать не может — игры у него нет: это держит сборщик по оглавлению
 * игры игрока до сборки.
 *
 * Список ограничений скопирован сюда нарочно — как у соседей: проверку нельзя ослабить правкой чужого пакета. Символ
 * доверия предъявить может только install-engine.
 */
/* Сам символ — в крошечном файле символов: он нужен реестру доверия на старте, а эта проверка грузится по вызову. */
export { LOCAL_SERVER_INTERIORS_TRUST } from "./container-trust-symbols.js";

export const SERVER_INTERIORS_SLOT = "server-interiors";
export const SERVER_INTERIORS_SCHEMA = 1;

export const SERVER_INTERIORS_MAX_UNITS = 24;
export const SERVER_INTERIORS_MAX_FILES_PER_UNIT = 600;
export const SERVER_INTERIORS_MAX_FILES = 2400;
export const SERVER_INTERIORS_MAX_FILE_BYTES = 160 * 1024 * 1024;
export const SERVER_INTERIORS_MAX_TOTAL_BYTES = 900 * 1024 * 1024;

export const SERVER_INTERIOR_EXTENSIONS = Object.freeze([
  "ytd",
  "ydr",
  "ydd",
  "yft",
  "ytyp",
]);

const UNIT_ID = /^p[0-9a-f]{8}$/;
/* Имя записи: строчные, без папок и без ведущего подчёркивания (манифестов в этом наборе нет). */
const FILE_NAME = /^[a-z0-9][a-z0-9._+~-]{0,119}$/;
/* Файлы карты (`hei_*`) игра берёт только из своей группы; `hei_prop_*` — обычные вещи. */
const GROUP_MAP_NAME = /^hei_(?!prop_)/;

const MANIFEST_KEYS = Object.freeze([
  "id",
  "version",
  "name",
  "editions",
  "scope",
  "adapter",
  "requiresLoader",
  "gameplayChanges",
  "capabilities",
  "slots",
  "serverInteriors",
  "files",
]);
const BLOCK_KEYS = Object.freeze([
  "schemaVersion",
  "sourceDigest",
  "interiors",
]);
const UNIT_KEYS = Object.freeze(["id", "names"]);
const FILE_KEYS = Object.freeze([
  "source",
  "target",
  "action",
  "entry",
  "merge",
  "size",
  "sha256",
]);
const CAPABILITIES = Object.freeze([
  "rpf-container-entry-v1",
  "astral-content-rpf-v1",
  "direct-update-rpf-v1",
  "direct-update-entries-v1",
]);

const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const hasExactKeys = (value, keys) =>
  isPlainObject(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const versionOf = (suffix) => `${SERVER_INTERIORS_SCHEMA}.0.0-${suffix}`;
const extensionOf = (name) => name.slice(name.lastIndexOf(".") + 1);

/** Контейнер интерьера: `p0123abcd` → `x64/astral/astral_srv_0123abcd.rpf`. */
export const serverInteriorContainer = (id) =>
  `x64/astral/astral_srv_${String(id).slice(1)}.rpf`;

export const isServerInteriorId = (value) => UNIT_ID.test(String(value || ""));

export const isServerInteriorsModId = (value) =>
  /^local-legacy-servint-[a-f0-9]{12}$/.test(String(value || ""));

/** Годится ли имя файла для записи в контейнер интерьера сервера. */
export function isServerInteriorFileName(name) {
  const value = String(name || "");
  if (!FILE_NAME.test(value)) return false;
  if (!SERVER_INTERIOR_EXTENSIONS.includes(extensionOf(value))) return false;
  /* Типы карт группы (`hei_*.ytyp`) игра берёт только из своей группы; модели и листы корпуса Diamond (`hei_ch3_12_*`) — обычные ресурсы. */
  return !(extensionOf(value) === "ytyp" && GROUP_MAP_NAME.test(value));
}

/** Хэш содержимого: отсортированные пары `номер/имя\nsha256`. Тот же набор правок даёт тот же id пакета. */
export function serverInteriorsDigest(units) {
  const lines = units
    .flatMap((unit) =>
      unit.files.map((file) => `${unit.id}/${file.name}\n${file.sha256}`),
    )
    .sort(compare);
  return createHash("sha256").update(lines.join("\n"), "utf8").digest("hex");
}

/** Манифест из описи собранных файлов: `units` — `[{ id, files: [{ name, size, sha256 }] }]`. */
export function buildServerInteriorsManifest(units) {
  const sorted = [...units]
    .map((unit) => ({
      id: unit.id,
      files: [...unit.files].sort((a, b) => compare(a.name, b.name)),
    }))
    .sort((a, b) => compare(a.id, b.id));
  const digest = serverInteriorsDigest(sorted);
  const suffix = digest.slice(0, 12);
  return {
    id: `local-legacy-servint-${suffix}`,
    version: versionOf(suffix),
    name: "Интерьеры серверов Astral",
    editions: ["Legacy"],
    scope: "game-root",
    adapter: "rpf-entry",
    requiresLoader: false,
    /* Вещи слоя «добавлено Astral» и спрятанные вещи меняют состав помещения — это не косметика. */
    gameplayChanges: true,
    capabilities: [...CAPABILITIES],
    slots: [SERVER_INTERIORS_SLOT],
    serverInteriors: {
      schemaVersion: SERVER_INTERIORS_SCHEMA,
      sourceDigest: `sha256:${digest}`,
      interiors: sorted.map((unit) => ({
        id: unit.id,
        names: unit.files.map((file) => file.name),
      })),
    },
    files: sorted.flatMap((unit) =>
      unit.files.map((file) => ({
        source: `payload/${unit.id}/${file.name}`,
        target: "update/update.rpf",
        action: "import",
        entry: `${serverInteriorContainer(unit.id)}/${file.name}`,
        merge: { strategy: "rpf-resource-layer-v1" },
        size: file.size,
        sha256: file.sha256,
      })),
    ),
  };
}

export function isLocalServerInteriorsManifest(manifest, edition) {
  // Fail-closed: любое несовпадение с эталонной формой — false без деталей.
  if (String(edition || "").toLowerCase() !== "legacy") return false;
  if (!hasExactKeys(manifest, MANIFEST_KEYS)) return false;
  if (!hasExactKeys(manifest.serverInteriors, BLOCK_KEYS)) return false;
  const idMatch = /^local-legacy-servint-([a-f0-9]{12})$/.exec(manifest.id);
  if (!idMatch) return false;
  const suffix = idMatch[1];
  if (manifest.version !== versionOf(suffix)) return false;
  if (
    typeof manifest.name !== "string" ||
    !manifest.name.trim() ||
    manifest.name.length > 120
  )
    return false;
  if (JSON.stringify(manifest.editions) !== JSON.stringify(["Legacy"]))
    return false;
  if (manifest.scope !== "game-root") return false;
  if (manifest.adapter !== "rpf-entry") return false;
  if (manifest.requiresLoader !== false) return false;
  if (manifest.gameplayChanges !== true) return false;
  if (JSON.stringify(manifest.capabilities) !== JSON.stringify(CAPABILITIES))
    return false;
  if (
    JSON.stringify(manifest.slots) !== JSON.stringify([SERVER_INTERIORS_SLOT])
  )
    return false;
  const block = manifest.serverInteriors;
  if (block.schemaVersion !== SERVER_INTERIORS_SCHEMA) return false;
  if (!/^sha256:[a-f0-9]{64}$/.test(block.sourceDigest || "")) return false;

  /* Интерьеры: по возрастанию номера, каждый по разу, у каждого — опись имён по возрастанию. */
  const interiors = block.interiors;
  if (
    !Array.isArray(interiors) ||
    !interiors.length ||
    interiors.length > SERVER_INTERIORS_MAX_UNITS
  )
    return false;
  const declared = new Map();
  let previous = "";
  let declaredTotal = 0;
  for (const unit of interiors) {
    if (!hasExactKeys(unit, UNIT_KEYS)) return false;
    if (
      typeof unit.id !== "string" ||
      !UNIT_ID.test(unit.id) ||
      unit.id <= previous
    )
      return false;
    previous = unit.id;
    if (
      !Array.isArray(unit.names) ||
      !unit.names.length ||
      unit.names.length > SERVER_INTERIORS_MAX_FILES_PER_UNIT
    )
      return false;
    let last = "";
    for (const name of unit.names) {
      if (
        typeof name !== "string" ||
        !isServerInteriorFileName(name) ||
        name <= last
      )
        return false;
      last = name;
    }
    declared.set(unit.id, new Set(unit.names));
    declaredTotal += unit.names.length;
  }

  const files = manifest.files;
  if (
    !Array.isArray(files) ||
    !files.length ||
    files.length > SERVER_INTERIORS_MAX_FILES
  )
    return false;
  if (files.length !== declaredTotal) return false;

  const everyName = new Set();
  const digestInput = new Map([...declared.keys()].map((id) => [id, []]));
  const seen = new Set();
  let total = 0;
  for (const file of files) {
    if (!hasExactKeys(file, FILE_KEYS)) return false;
    if (typeof file.source !== "string") return false;
    /* `payload/<номер>/<имя>`: номер — из манифеста, имя — из описи этого интерьера. */
    const parts = file.source.split("/");
    if (parts.length !== 3 || parts[0] !== "payload") return false;
    const [, id, name] = parts;
    const names = declared.get(id);
    if (!names || !names.has(name)) return false;
    if (!isServerInteriorFileName(name)) return false;
    const key = `${id}/${name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    if (file.target !== "update/update.rpf") return false;
    if (file.action !== "import") return false;
    if (file.entry !== `${serverInteriorContainer(id)}/${name}`) return false;
    if (!hasExactKeys(file.merge, ["strategy"])) return false;
    if (file.merge.strategy !== "rpf-resource-layer-v1") return false;
    if (
      !Number.isInteger(file.size) ||
      file.size < 1 ||
      file.size > SERVER_INTERIORS_MAX_FILE_BYTES
    )
      return false;
    total += file.size;
    if (total > SERVER_INTERIORS_MAX_TOTAL_BYTES) return false;
    if (!/^[a-f0-9]{64}$/.test(file.sha256 || "")) return false;
    if (everyName.has(name)) return false;
    everyName.add(name);
    digestInput.get(id).push({ name, sha256: file.sha256 });
  }

  // id, версия и опись связаны одним хэшем содержимого.
  const digest = serverInteriorsDigest(
    [...digestInput].map(([id, list]) => ({ id, files: list })),
  );
  if (block.sourceDigest !== `sha256:${digest}`) return false;
  if (suffix !== digest.slice(0, 12)) return false;
  return true;
}
