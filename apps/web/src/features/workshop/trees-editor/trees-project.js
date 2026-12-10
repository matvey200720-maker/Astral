/*
 * Работа плитки «Деревья: гирлянды и листопад»: один объект на оба раздела.
 *
 *   { schema: 1, garlands: {…}, leaves: {…} }
 *
 * `leaves` разбирает и чистит договор листопада (`@modovik/tree-fx/leaves.js`),
 * `garlands` — раздел гирлянд (он же отдаёт свои умолчания): здесь он идёт как
 * есть, лишь бы это был объект. У обоих значение — «общие поля + `groups` +
 * `models`» (`@modovik/tree-fx/tree-overrides.js`): настройки по лесенке
 * «все деревья → группа → это дерево».
 */

import {
  normalizeTreeLeaves,
  TREE_LEAVES_DEFAULTS,
} from "@modovik/tree-fx/leaves.js";

export const TREES_PROJECT_SCHEMA = 1;

const plain = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function createTreesProject() {
  return {
    schema: TREES_PROJECT_SCHEMA,
    name: "",
    garlands: {},
    leaves: normalizeTreeLeaves({}),
  };
}

/** Работа в чистом виде: чужое и лишнее отброшено, листопад — по договору. */
export function normalizeTreesProject(input) {
  const source = plain(input) ? input : {};
  return {
    schema: TREES_PROJECT_SCHEMA,
    name: typeof source.name === "string" ? source.name.slice(0, 80) : "",
    garlands: plain(source.garlands) ? source.garlands : {},
    leaves: normalizeTreeLeaves(source.leaves),
  };
}

export function parseTreesProject(text) {
  try {
    return normalizeTreesProject(JSON.parse(String(text)));
  } catch {
    return createTreesProject();
  }
}

export const serializeTreesProject = (project) =>
  JSON.stringify(normalizeTreesProject(project));

const hasOwn = (part) => plain(part) && Object.keys(part).length > 0;

/** Листопад в работе что-то делает: включён где-нибудь или меняет штатный листопад игры. */
export function treesLeavesActive(leaves) {
  const work = normalizeTreeLeaves(leaves);
  if (work.on) return true;
  return [
    ...Object.values(work.groups || {}),
    ...Object.values(work.models || {}),
  ].some((part) => part.on === true);
}

/** Гирлянды в работе что-то делают: хоть что-то включено или назначено. */
export function treesGarlandsActive(garlands) {
  if (!plain(garlands)) return false;
  return (
    garlands.on === true ||
    Object.values(plain(garlands.groups) ? garlands.groups : {}).some(
      (part) => part?.on === true,
    ) ||
    Object.values(plain(garlands.models) ? garlands.models : {}).some(
      (part) => part?.on === true,
    )
  );
}

/** Ничего не включено — ставить нечего. */
export const treesProjectIsEmpty = (input) => {
  const project = normalizeTreesProject(input);
  return (
    !treesLeavesActive(project.leaves) && !treesGarlandsActive(project.garlands)
  );
};

/** Отпечаток для «Применить»: только то, что уходит в игру (без имени). */
export function treesProjectSignature(input) {
  const { name: _name, ...rest } = normalizeTreesProject(input);
  return JSON.stringify(treesProjectIsEmpty(rest) ? { empty: true } : rest);
}

/** Работа словами для строки состояния. */
export function describeTreesProject(input) {
  const project = normalizeTreesProject(input);
  const parts = [];
  if (treesLeavesActive(project.leaves)) parts.push("листопад");
  if (treesGarlandsActive(project.garlands)) parts.push("гирлянды");
  const own =
    Object.keys(project.leaves.models || {}).length +
    Object.keys(project.leaves.groups || {}).length +
    (hasOwn(project.garlands.models)
      ? Object.keys(project.garlands.models).length
      : 0) +
    (hasOwn(project.garlands.groups)
      ? Object.keys(project.garlands.groups).length
      : 0);
  if (own) parts.push(`со своими настройками: ${own}`);
  return parts.join(" · ");
}

export { TREE_LEAVES_DEFAULTS };
