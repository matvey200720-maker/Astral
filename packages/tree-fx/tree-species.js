/*
 * Вид дерева по данным игры — для листопада «По виду дерева».
 *
 * Берётся то, что игра сама говорит о дереве: имя модели, имена материалов
 * листвы (`leaves` описи: у берёзы с «чужим» именем модели в материалах стоит
 * `birch_leaf`) и метка штатного листопада (`AMB_FALLING_LEAVES_FICUS`). Вид
 * даёт лист (`form`) и, где он нужен для правдоподобия, свой цвет: у жакаранды
 * сыплются не листья, а сиреневые лепестки цветов. Виды без своего листа
 * (олива, эвкалипт, мескит) игра ведёт общей меткой — им остаются «разные
 * листья».
 */

const SPECIES = Object.freeze([
  Object.freeze({
    id: "jacaranda",
    pattern: /jacada|jacaranda/,
    form: "petals",
    colour: "#a77be0",
  }),
  Object.freeze({ id: "maple", pattern: /maple/, form: "maple" }),
  Object.freeze({ id: "birch", pattern: /birch/, form: "birch" }),
  Object.freeze({ id: "oak", pattern: /oak/, form: "oak" }),
  Object.freeze({ id: "ficus", pattern: /ficus/, form: "ficus" }),
]);

const lower = (value) => String(value ?? "").toLowerCase();

/**
 * Вид дерева: `{ id, form, colour? }` или `null`, когда игра о виде молчит.
 * `tree` — запись описи или крона: `{ model, leaves?, stockLeaf? }`.
 */
export function treeSpeciesOf(tree) {
  const model = lower(tree?.model);
  const byName = SPECIES.find((item) => item.pattern.test(model));
  if (byName) return byName;
  const materials = (Array.isArray(tree?.leaves) ? tree.leaves : [])
    .map(lower)
    .join(" ");
  const byMaterial = SPECIES.find((item) => item.pattern.test(materials));
  if (byMaterial) return byMaterial;
  const tags = (Array.isArray(tree?.stockLeaf) ? tree.stockLeaf : [])
    .map(lower)
    .join(" ");
  return /ficus/.test(tags)
    ? SPECIES.find((item) => item.id === "ficus")
    : null;
}
