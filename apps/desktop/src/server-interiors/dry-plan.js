/*
 * «Интерьеры серверов»: сухой план для окна (28.11.2026, int-install) — «что не установится для текущей работы» ДО кнопки «Установить».
 *
 * Берёт ту же сборку, что установка (`buildServerInteriorsPackage`), в режиме `dryRun`: файлы, отчёт и место в update.rpf считаются как при установке,
 * но на диск ничего не пишется — ни пакет, ни игра. Ответ окну:
 *   { ok: true, empty, ytyp, files, bytes, painted, shined, hidden, additions, items (вещи с обликом копией модели), exterior, dependencies,
 *     interiors: [{ key, label, files, bytes, sheets, shined, hidden, additions, exterior, dependencies }],
 *     unexpressed: [{ kind, … }],  // сторож строения и политика Majestic (`SERVER_INTERIORS_NOTES`)
 *     skipped: [{ kind, entity, args, why, interior }],  // вещи и файлы, что не легли (`SERVER_INTERIORS_SKIPS`)
 *     overridesGame: [имя] }
 *   { ok: false, refusal: { key, template, args } } — отказ установки словами (`SERVER_INTERIORS_REFUSALS`): окно переводит `template`, вставляет `args`.
 * Правок нет — `{ ok: true, empty: true }`: это не отказ, а пустой план. Чужая ошибка (не отказ установки) уходит окну отказом IPC.
 */

import { SERVER_INTERIOR_PROJECT_IDS } from "@modovik/climb-contract/recolor/server-interiors/capabilities";
import {
  SERVER_INTERIORS_REFUSALS,
  buildServerInteriorsPackage,
  stockSheetsAllowed,
  ytypEditsAllowed,
} from "./install.js";
import { interiorModelsAllowed } from "./place-models.js";

/** Политика своих объектов по проектам (`interiorModelsAllowed`): окно подаёт `models[проект]` таблице возможностей. */
const modelsPolicy = () =>
  Object.fromEntries(
    SERVER_INTERIOR_PROJECT_IDS.map((id) => [id, interiorModelsAllowed(id)]),
  );

const EMPTY = Object.freeze({
  files: 0,
  bytes: 0,
  painted: 0,
  shined: 0,
  hidden: 0,
  additions: 0,
  items: 0,
  exterior: 0,
  dependencies: 0,
  interiors: [],
  unexpressed: [],
  skipped: [],
  overridesGame: [],
});

const interiorLine = (item) => ({
  key: item.key,
  label: item.label,
  files: item.files,
  bytes: item.bytes,
  sheets: item.sheets,
  shined: item.shined,
  hidden: item.hidden,
  additions: item.additions,
  exterior: item.exterior,
  dependencies: item.dependencies,
});

/**
 * `input` — `{ project: работа, gameRoot, images? }`, как у «Применить» (`images` — свои картинки листов, нужны, если они есть в работе).
 * `deps` — подмена в тестах: `build`, `tools`, `compile`.
 */
export async function serverInteriorsDryPlan({ stateDir, input, deps = {} }) {
  const build = deps.build || buildServerInteriorsPackage;
  const ytyp = ytypEditsAllowed("majestic");
  const stock = stockSheetsAllowed();
  const models = modelsPolicy();
  try {
    const built = await build(input?.project, stateDir, {
      gameRoot: String(input?.gameRoot || ""),
      images: input?.images ?? null,
      keys: input?.keys ?? null,
      targetId: String(input?.targetId || ""),
      compile: deps.compile ?? null,
      tools: deps.tools || {},
      dryRun: true,
    });
    const summary = built.summary;
    return {
      ok: true,
      empty: false,
      ytyp,
      models,
      stock,
      files: built.manifest.files.length,
      bytes: summary.bytes,
      painted: summary.painted,
      shined: summary.shined,
      hidden: summary.hidden,
      additions: summary.additions,
      items: summary.items ?? 0,
      exterior: summary.exterior,
      dependencies: summary.dependencies,
      interiors: summary.interiors.map(interiorLine),
      unexpressed: summary.unexpressed,
      skipped: summary.skipped,
      overridesGame: summary.overridesGame,
    };
  } catch (error) {
    if (error?.code === "nothing")
      return { ok: true, empty: true, ytyp, models, stock, ...EMPTY };
    const template = SERVER_INTERIORS_REFUSALS[error?.code];
    if (!template) throw error;
    return {
      ok: false,
      ytyp,
      models,
      stock,
      refusal: {
        key: error.code,
        template,
        args: Array.isArray(error.args) ? error.args : [],
        /* Отказ «правки не коснулись ни одного файла» несёт строки причин: окно показывает их под словами отказа. */
        skipped: Array.isArray(error.skipped) ? error.skipped : [],
        unexpressed: Array.isArray(error.unexpressed) ? error.unexpressed : [],
      },
    };
  }
}
