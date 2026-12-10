import { createHash } from "node:crypto";
import { TREE_DLC_ENTRIES } from "./tree-dlc-names.js";
import {
  TREE_DLCPATCH_COPIES,
  treeDlcPatchCopy,
} from "./tree-dlcpatch-names.js";
import {
  TREE_PACKAGE_MODELS,
  TREE_PACKAGE_YTYPS,
} from "./tree-package-names.js";
import {
  TREES_DLC_CAPABILITY,
  TREES_DLC_METADATA,
  TREES_DLC_STREAM,
  TREES_DLC_TARGET,
} from "./trees-dlc.js";

/*
 * Деревья мастерской — правленые модели деревьев и описания их архетипов в
 * своих архивах Astral.
 *
 * Плитка «Деревья: гирлянды и листопад» меняет модели деревьев (гирлянды:
 * новая геометрия и лист цветов) и описания архетипов `.ytyp` (листопад:
 * расширение с частицами у дерева). Эти файлы живут в архивах игры, трогать
 * которые Astral не вправе, поэтому правленые копии уезжают в свои архивы.
 * Куда именно — решает имя файла, а пакет у деревьев один:
 *
 *   • все модели деревьев и описания из основных архивов (`x64*.rpf`) — в
 *     контейнер слоя Astral `x64/astral/astral_trees.rpf` внутри update.rpf:
 *     слой зарегистрирован с `overlay`, и игра берёт одноимённый ресурс из него
 *     (так же устроены фонари мастерской, `lamp-lights-manifest-trust.js`).
 *     Модель из пака Rockstar контейнер тоже перекрывает: потоковые файлы игра
 *     ищет по имени, а на GTA 5 RP контейнер — то немногое от Astral, что клиент
 *     читает (свои пакеты Astral RAGE MP не подключает);
 *   • описание архетипов из пака Rockstar (`tree-dlc-names.js`) — в свой пакет
 *     `astral_trees` (`trees-dlc.js`): типы из контейнера паку проигрывают (так
 *     было у мест мастерской 06.10.2026), а пакет с `order` выше паков берёт имя
 *     на себя. Сами паки Rockstar не переписываются;
 *   • тот же пак из списка подмен игры — ещё и копией вложенного архива с этим
 *     описанием в `update.rpf:dlc_patch/<пак>/…` (`tree-dlcpatch-names.js`): свой
 *     пакет RAGE MP не подключает, а подмену файлов пака читает. Копия без своего
 *     описания в том же пакете не принимается.
 *
 * Данные вне моделей (строки `entityfx.dat`, ядра частиц) ставятся нативным
 * патчем update.rpf рядом — у них общие с другими редакторами файлы и своя
 * стопка точек отката.
 *
 * Строгая форма: только модели из описи деревьев и файлы описаний их
 * архетипов (`tree-package-names.js`, совпадение с описью держит тест), и
 * каждое имя — только на своём месте.
 * Символ доверия предъявить может только install-engine.
 */
export const LOCAL_TREE_PACKAGE_TRUST = Symbol("local-tree-package");

export const TREE_PACKAGE_CONTAINER = "x64/astral/astral_trees.rpf";
export const TREE_PACKAGE_SLOT = "tree-package";
export const TREE_PACKAGE_SCHEMA = 1;

const MODELS = new Set(TREE_PACKAGE_MODELS);
const YTYPS = new Set(TREE_PACKAGE_YTYPS);
/* Высокие деревья с гирляндой — крупнее фонаря: ограничение на один ресурс шире, чем у фонарей. */
const MAX_FILES =
  TREE_PACKAGE_MODELS.length +
  TREE_PACKAGE_YTYPS.length +
  TREE_DLCPATCH_COPIES.length;
const MAX_RESOURCE_BYTES = 24 * 1024 * 1024;
/* Копия — весь вложенный архив пака; самый большой из них (04.12.2026) — 45 МиБ. */
const MAX_COPY_BYTES = 64 * 1024 * 1024;

/** Имя файла, которое вправе нести пакет деревьев: модель из описи (`.ydr` или `.yft`), описание архетипов или копия вложенного архива пака. */
export function isTreePackageFileName(name) {
  const text = String(name || "");
  const dot = text.lastIndexOf(".");
  if (dot < 1) return false;
  const stem = text.slice(0, dot);
  const extension = text.slice(dot + 1);
  if (extension === "ytyp") return YTYPS.has(text);
  if (extension === "rpf") return Boolean(treeDlcPatchCopy(text));
  return (extension === "ydr" || extension === "yft") && MODELS.has(stem);
}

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
  "treePackage",
  "files",
]);
const TREE_KEYS = Object.freeze([
  "schemaVersion",
  "sourceDigest",
  "resourceCount",
]);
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

/* Имя описания из пака Rockstar → архив нашего пакета: описания из архивов данных карты (`…_metadata.rpf`) — своим архивом. */
const PACK_ARCHIVE_OF = new Map(
  Object.values(TREE_DLC_ENTRIES).flatMap((entries) =>
    entries.map((entry) => {
      const slash = entry.lastIndexOf("/");
      const metadata = entry.slice(0, slash).endsWith("_metadata.rpf");
      return [
        entry.slice(slash + 1),
        metadata ? TREES_DLC_METADATA : TREES_DLC_STREAM,
      ];
    }),
  ),
);

/** Куда в игре ложится файл деревьев: архив и запись внутри него. */
export function treePackagePlace(name) {
  const copy = treeDlcPatchCopy(name);
  if (copy) return { target: "update/update.rpf", entry: copy.entry };
  const archive = PACK_ARCHIVE_OF.get(name);
  return archive
    ? { target: TREES_DLC_TARGET, entry: `${archive}/${name}` }
    : {
        target: "update/update.rpf",
        entry: `${TREE_PACKAGE_CONTAINER}/${name}`,
      };
}

/* Права пакета: право на свой пакет дополнения — только когда в нём есть файлы. */
const capabilitiesOf = (names) =>
  names.some((name) => PACK_ARCHIVE_OF.has(name))
    ? [...CAPABILITIES, TREES_DLC_CAPABILITY]
    : [...CAPABILITIES];

const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const hasExactKeys = (value, keys) =>
  isPlainObject(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));

const versionOf = (suffix) => `${TREE_PACKAGE_SCHEMA}.0.0-${suffix}`;

/** Хэш содержимого: одинаковые деревья — один и тот же id пакета. */
export function treePackageDigest(files) {
  const lines = files
    .map((file) => {
      const line = `${file.name}\n${file.sha256}`;
      const archive = PACK_ARCHIVE_OF.get(file.name);
      return archive ? `${line}\n${archive}` : line;
    })
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return createHash("sha256").update(lines.join("\n"), "utf8").digest("hex");
}

export const isTreePackageModId = (value) =>
  /^local-legacy-tree-package-[a-f0-9]{12}$/.test(String(value || ""));

/** Манифест деревьев из описи собранных файлов `{ name, size, sha256 }`. */
export function buildTreePackageManifest(files) {
  const digest = treePackageDigest(files);
  const suffix = digest.slice(0, 12);
  return {
    id: `local-legacy-tree-package-${suffix}`,
    version: versionOf(suffix),
    name: "Деревья Astral",
    editions: ["Legacy"],
    scope: "game-root",
    adapter: "rpf-entry",
    requiresLoader: false,
    // Гирлянды и листопад — картинка, правил игры они не меняют.
    gameplayChanges: false,
    capabilities: capabilitiesOf(files.map((file) => file.name)),
    slots: [TREE_PACKAGE_SLOT],
    treePackage: {
      schemaVersion: TREE_PACKAGE_SCHEMA,
      sourceDigest: `sha256:${digest}`,
      resourceCount: files.length,
    },
    files: [...files]
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      .map((file) => ({
        source: `payload/${file.name}`,
        target: treePackagePlace(file.name).target,
        action: "import",
        entry: treePackagePlace(file.name).entry,
        merge: { strategy: "rpf-resource-layer-v1" },
        size: file.size,
        sha256: file.sha256,
      })),
  };
}

export function isLocalTreePackageManifest(manifest, edition) {
  // Fail-closed: любое несовпадение с эталонной формой — false без деталей.
  if (String(edition || "").toLowerCase() !== "legacy") return false;
  if (!hasExactKeys(manifest, MANIFEST_KEYS)) return false;
  if (!hasExactKeys(manifest.treePackage, TREE_KEYS)) return false;
  const idMatch = /^local-legacy-tree-package-([a-f0-9]{12})$/.exec(
    manifest.id,
  );
  if (!idMatch) return false;
  const suffix = idMatch[1];
  if (manifest.version !== versionOf(suffix)) return false;
  if (typeof manifest.name !== "string" || !manifest.name.trim()) return false;
  if (manifest.name.length > 120) return false;
  if (JSON.stringify(manifest.editions) !== JSON.stringify(["Legacy"]))
    return false;
  if (manifest.scope !== "game-root") return false;
  if (manifest.adapter !== "rpf-entry") return false;
  if (manifest.requiresLoader !== false) return false;
  if (manifest.gameplayChanges !== false) return false;
  if (JSON.stringify(manifest.slots) !== JSON.stringify([TREE_PACKAGE_SLOT]))
    return false;
  if (manifest.treePackage.schemaVersion !== TREE_PACKAGE_SCHEMA) return false;
  if (!/^sha256:[a-f0-9]{64}$/.test(manifest.treePackage.sourceDigest || ""))
    return false;

  const files = manifest.files;
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_FILES)
    return false;
  if (manifest.treePackage.resourceCount !== files.length) return false;
  const seen = new Set();
  const digestInput = [];
  for (const file of files) {
    if (!hasExactKeys(file, FILE_KEYS)) return false;
    if (typeof file.source !== "string" || !file.source.startsWith("payload/"))
      return false;
    const name = file.source.slice("payload/".length);
    if (!isTreePackageFileName(name) || seen.has(name)) return false;
    seen.add(name);
    const place = treePackagePlace(name);
    if (file.target !== place.target) return false;
    if (file.action !== "import") return false;
    if (file.entry !== place.entry) return false;
    if (!hasExactKeys(file.merge, ["strategy"])) return false;
    if (file.merge.strategy !== "rpf-resource-layer-v1") return false;
    if (
      !Number.isInteger(file.size) ||
      file.size < 1 ||
      file.size > (treeDlcPatchCopy(name) ? MAX_COPY_BYTES : MAX_RESOURCE_BYTES)
    )
      return false;
    if (!/^[a-f0-9]{64}$/.test(file.sha256 || "")) return false;
    digestInput.push({ name, sha256: file.sha256 });
  }
  const names = digestInput.map((file) => file.name);
  /* Копия архива пака — только рядом с тем же описанием в своём пакете: одной она в игру не идёт. */
  if (
    names.some((name) => {
      const copy = treeDlcPatchCopy(name);
      return copy && !names.includes(copy.ytyp);
    })
  )
    return false;
  if (
    JSON.stringify(manifest.capabilities) !==
    JSON.stringify(capabilitiesOf(names))
  )
    return false;
  const digest = treePackageDigest(digestInput);
  if (manifest.treePackage.sourceDigest !== `sha256:${digest}`) return false;
  if (suffix !== digest.slice(0, 12)) return false;
  return true;
}
