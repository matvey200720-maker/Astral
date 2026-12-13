/*
 * NPC в игру и из игры (13.12.2026, только Astral Alpha и dev).
 *
 * План собирает заплатки в потоке чтения игры (перекраска листов, прозрачность, подмена модели, закрепление вида), «Применить»
 * кладёт ровно собранное в `update.rpf`. Одна работа на все NPC: что не вошло в проект, но стояло от Astral, служба убирает сама.
 * «Убрать из игры» — отдельная работа в той же очереди, чтобы две записи в `update.rpf` не шли разом.
 *
 * Запись о том, что стоит, ведёт главный процесс (`apps/desktop/src/npc/npc-state.js`): её видно в списке NPC (`listNpc`).
 */

import { applyNpc, planNpc, removeNpc } from "../../../../api.js";
import { locateLegacyTarget } from "../game-root.js";

export const NPC_INSTALL_KEY = "astral.npc.install.v1";
export const NPC_REMOVE_KEY = "astral.npc.remove.v1";

/**
 * @param {{ project: object, report?: Function }} input
 * @returns {Promise<{ result: object, record: null }>}
 */
export async function installNpc({ project, report = null }) {
  const game = await locateLegacyTarget();
  report?.({ step: "prepare" });
  const plan = await planNpc({ gameRoot: game.path, project });
  if (plan?.status === "unchanged") return { result: plan, record: null };
  const result = await applyNpc({ gameRoot: game.path, planId: plan.planId });
  return { result: { ...result, project }, record: null };
}

/** @returns {Promise<{ result: object, record: null }>} */
export async function uninstallNpc({ report = null } = {}) {
  const game = await locateLegacyTarget();
  report?.({ step: "prepare" });
  const result = await removeNpc({ gameRoot: game.path });
  return { result, record: null };
}
