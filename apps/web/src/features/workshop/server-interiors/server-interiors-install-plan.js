/*
 * «Интерьеры серверов»: сухой план установки — «что не установится для текущей работы» до кнопки «Установить» (28.11.2026). Ту же сборку, что установка,
 * главный процесс считает без записи (`apps/desktop/src/server-interiors/dry-plan.js`). Здесь — запрос и разрешения плана для таблицы возможностей:
 * правки типов (`ytyp`), свои объекты проекта (`models`) и перекраску штатных вещей листами модели (`stock`) разрешает главный процесс, без ответа плана
 * всё выключено.
 */

import { SERVER_INTERIORS_CONTRACT } from "@modovik/climb-contract/recolor/server-interiors/project";
import { serverInteriorsPlan } from "../../../api.js";
import { serverInteriorsImages } from "./server-interiors-install.js";

/** Пауза после последней правки, прежде чем считать: на движение ползунка план не пересчитывается. */
export const PLAN_PAUSE_MS = 1500;

/** Ответ главного процесса по работе: та же работа и картинки, что у «Установить», и найденная папка игры. */
export async function requestServerPlan({ project, gameRoot }) {
  const snapshot = SERVER_INTERIORS_CONTRACT.normalize(project);
  const images = await serverInteriorsImages(snapshot);
  return serverInteriorsPlan({
    project: snapshot,
    gameRoot,
    ...(images ? { images } : {}),
  });
}

const NOTHING = Object.freeze({ ytyp: false, models: null, stock: false });
let policy = NOTHING;
const listeners = new Set();

function publish(next) {
  policy = next;
  for (const listener of listeners) listener();
}

export const rememberPlanPolicy = (answer) =>
  publish(
    Object.freeze({
      ytyp: answer?.ytyp === true,
      models: answer?.models || null,
      stock: answer?.stock === true,
    }),
  );
export const forgetPlanPolicy = () => publish(NOTHING);

/** Разрешения последнего плана как есть — снимок для подписки. */
export const currentPlanPolicy = () => policy;

/** Аргументы `serverInteriorCapabilities` для проекта: `{ ytyp, models, stock }`, все `false` без ответа плана. */
export const serverPlanPolicy = (project, from = policy) => ({
  ytyp: from.ytyp,
  models: from.models?.[project] === true,
  stock: from.stock === true,
});

export function subscribePlanPolicy(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
