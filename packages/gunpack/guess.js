// Игровые имена для файлов с произвольными именами, когда канал говорит ровно об одном стволе.
import {
  isGameComponentName,
  weaponById,
} from "@modovik/rpf-inspector/weapon-identity";

const GAME_NAME = /^w_[a-z]{2}_/i;
const MODEL_FILE = { suffix: /\.ydr$/i, extension: ".ydr", separators: ["_"] };
const TEXTURE_FILE = { suffix: /\.ytd$/i, extension: ".ytd", separators: ["+", "_"] };

function describeFile({ path }) {
  const text = String(path || "");
  return { path, text, name: text.slice(text.lastIndexOf("/") + 1) };
}

const stemOf = (file, kind) => file.name.slice(0, -kind.extension.length).toLowerCase();

// Первая из самых коротких основ, если остальные от неё производны; иначе набор спорный.
function baseOfSet(stems, separators) {
  const base = stems.reduce((shortest, stem) => (stem.length < shortest.length ? stem : shortest));
  const related = stems.every(
    (stem) => stem === base || separators.some((mark) => stem.startsWith(base + mark)),
  );
  return related ? base : null;
}

// Пары «исходный путь — новое имя» для одного вида файлов или null, если набор спорный.
function renamesOfKind(described, kind, gameModel) {
  const files = described.filter((file) => kind.suffix.test(file.text));
  if (files.length === 0) return [];
  const stems = files.map((file) => stemOf(file, kind));
  const base = baseOfSet(stems, kind.separators);
  if (base === null) return null;
  return files.map((file, index) => [
    file.path,
    `${gameModel}${stems[index].slice(base.length)}${kind.extension}`,
  ]);
}

export function guessRenamed(files, channel) {
  const weapons = channel?.weapons;
  if (weapons?.length !== 1) return null;
  const gameModel = weaponById(weapons[0])?.model;
  if (!gameModel) return null;

  const described = (files || []).map(describeFile);
  if (described.some((file) => GAME_NAME.test(file.name))) return null;

  const models = renamesOfKind(described, MODEL_FILE, gameModel);
  if (!models || models.length === 0) return null;
  const textures = renamesOfKind(described, TEXTURE_FILE, gameModel);
  if (!textures) return null;
  return new Map([...models, ...textures]);
}

/*
 * Опечатка автора — приставка ствола дважды: «w_sr_w_sr_precisionrifle_reh_mag1.ydr» (пак «702 v2 gp», 04.12.2026).
 * Игра ищет файл по имени модели и такой не загрузит, а опись считает его незнакомой моделью — в пак он не входил.
 * Имена из таблицы компонентов (`weapon-identity.js`, по данным игры) — не опечатка: их не трогаем.
 * Пары «исходный путь — имя без повтора» или null. Если рядом уже лежит файл с исправленным именем, автор положил
 * оба — этот файл не трогаем.
 */
const DOUBLED_PREFIX = /^(w_[a-z]{2}_)\1(.+\.(?:ydr|ytd|yft))$/i;

export function typoRenamed(files) {
  const described = (files || []).map(describeFile);
  const taken = new Set(described.map((file) => file.text.toLowerCase()));
  const renames = new Map();
  for (const file of described) {
    const match = DOUBLED_PREFIX.exec(file.name);
    if (!match) continue;
    /* Двойная приставка бывает настоящей: `w_sr_w_sr_precisionrifle_reh_mag1` — компонент точной винтовки в данных игры (v3717), под другим именем игра его не возьмёт. */
    if (isGameComponentName(file.name)) continue;
    const target = `${match[1]}${match[2]}`;
    const folder = file.text.slice(0, Math.max(file.text.lastIndexOf("/"), 0));
    const full = (folder ? `${folder}/${target}` : target).toLowerCase();
    if (taken.has(full)) continue;
    taken.add(full);
    renames.set(file.path, target);
  }
  return renames.size ? renames : null;
}

function renamedEntry(entry, rename) {
  const target = rename.get(entry.path);
  if (!target) return entry;
  const source = String(entry.path || "");
  const folder = source.slice(0, Math.max(source.lastIndexOf("/"), 0));
  return {
    ...entry,
    path: folder ? `${folder}/${target}` : String(target),
    renamedFrom: entry.path,
    read: () => entry.read(),
  };
}

export function renamedTree(tree, rename) {
  const files = (tree?.files || []).map((entry) => renamedEntry(entry, rename));
  return { ...tree, files };
}
