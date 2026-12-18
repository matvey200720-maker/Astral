import { defaultImpactZone } from "@modovik/ptfx-studio";
import { coreCardSheets } from "../catalog/part-covers/fx-frame-cover.js";
import { AUTHOR_HIT, authorClones, coreCardOf, coreCoverPlan } from "../catalog/part-covers/core-cover.js";

/*
 * Ядро автора в живой петле попаданий (12.12.2026). Печь обложек снимает «Эффекты» редукса его ядром (`cover-stage.js: authorHitShot`), а окну ядро (10 МБ,
 * разбор движком) недоступно: сборка редукса кладёт разбор в кит (`packages/fx-loops/hit-kit.js`), окно собирает из него ту же
 * карточку (`coreCardOf`) и тот же план (`coreCoverPlan`), что кадр обложки. База сцены попаданий при этом — игрока, с правилом автора под именем клона зоны.
 *
 * Зоны петли у такого кита — «играют, но своих слоёв нет»: клон зоны — само правило автора (`astral_preview_<зона>_front`, у правила на выходе пули — `…_back`,
 * у автора с эффектом на обеих сторонах — оба), слои мастерской ему не нужны.
 * У кита без правила (`merge.blank`: автор убрал попадание) клона нет — зона молчит, и это правда.
 */

const CLONE_ZONES = Object.freeze(["body", "head"]);

/** Зоны автора: играют, слоёв нет — правило идёт клоном из ядра, а не слоем мастерской. */
export const authorZones = () => Object.fromEntries(CLONE_ZONES.map((zone) => [zone, { ...defaultImpactZone(zone), enabled: true, layers: [] }]));

/** Карточка из файлов кита или `null`: не кит правила автора. */
export function authorCardOf(files) {
  const card = coreCardOf(files);
  return card?.strategy === AUTHOR_HIT ? card : null;
}

/**
 * База сцены попаданий с правилом автора: `{ base }` или `{ reason }` (правил игры у игрока нет, выгрузки правила в ките нет).
 * Правило одно на обе зоны: печь берёт первое видимое правило таблицы (вход, потом выход), зона голову не различает.
 */
export async function authorHitBase(base, card) {
  if (!base?.impact?.model?.core) return { reason: "правил сцены попаданий из игры нет" };
  const sheets = await coreCardSheets(base, card);
  const plan = coreCoverPlan(base, { ...card, sheets });
  if (!plan.base) return { reason: plan.reason || "кит не собрался" };
  /* Клоны тела уже в ядре сцены (`core-cover.js`): голове — те же правила под её именами. */
  const core = plan.base.impact.model.core;
  const bodyClones = authorClones("body", card.merge).map((clone) => core.effects?.[clone.name]);
  for (const zone of CLONE_ZONES.filter((id) => id !== "body")) {
    authorClones(zone, card.merge).forEach((clone, index) => {
      if (bodyClones[index]) core.effects[clone.name] = structuredClone(bodyClones[index]);
    });
  }
  const effect = bodyClones.some(Boolean);
  return { base: plan.base, blank: plan.blankOk === true && !effect };
}
