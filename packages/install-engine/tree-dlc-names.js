/*
 * Описания архетипов деревьев (`.ytyp`), действующая копия которых лежит в паке
 * игры (`update/x64/dlcpacks/<пак>/dlc.rpf`): вложенный архив и файл. Копия
 * описи деревьев мастерской (`packages/tree-fx/tree-set.js`: поле `ytyp` с
 * `ytypPlace: "dlc"`). Контейнер в update.rpf описание из пака не перекрывает,
 * поэтому правленый файл с таким именем едет в свой пакет `astral_trees`
 * (`trees-dlc.js`). Моделей здесь нет: любую модель дерева, и из пака тоже,
 * несёт контейнер. По этой таблице пакет деревьев решает, куда кладётся имя
 * (`tree-package-manifest-trust.js`); сверка с описью лежит в тесте деревьев.
 */
export const TREE_DLC_ENTRIES = Object.freeze({
  mp2023_02: Object.freeze([
    "x64/levels/gta5/props/prop_m23_2_holiday.rpf/m23_2_prop_m23_2_holiday.ytyp",
  ]),
  mp2024_01: Object.freeze([
    "x64/levels/gta5/props/prop_m24_1_accs_02.rpf/m24_1_prop_m24_1_accs_02.ytyp",
  ]),
  mp2025_02: Object.freeze([
    "x64/levels/gta5/props/prop_m25_2_decorations.rpf/m25_2_prop_m25_2_decorations.ytyp",
    "x64/levels/gta5/props/prop_m25_2_interiors.rpf/m25_2_prop_m25_2_interiors.ytyp",
  ]),
  mp2026_01: Object.freeze([
    "x64/levels/gta5/props/prop_m26_1_accs_02.rpf/m26_1_prop_m26_1_accs_02.ytyp",
  ]),
  mpchristmas2: Object.freeze([
    "x64/levels/gta5/props/v_christmas_tree.rpf/v_christmas_tree.ytyp",
  ]),
  mpchristmas2017: Object.freeze([
    "x64/levels/gta5/props/x17dlc_props_int_lev_des.rpf/xm_x17dlc_props_int_lev_des.ytyp",
  ]),
  mpchristmas2018: Object.freeze([
    "x64/levels/gta5/props/prop_arena_obstacles_scifi.rpf/xs_prop_arena_obstacles_scifi.ytyp",
  ]),
  mpchristmas3: Object.freeze([
    "x64/levels/gta5/props/prop_xm3_accs_02.rpf/xm3_prop_xm3_accs_02.ytyp",
  ]),
  mpvinewood: Object.freeze([
    "x64/levels/gta5/props/prop_vw_accs_01.rpf/vw_prop_vw_accs_01.ytyp",
    "x64/levels/gta5/props/prop_vw_casino_art_03.rpf/vw_prop_vw_casino_art_03.ytyp",
  ]),
  mpxmas_604490: Object.freeze([
    "x64/levels/gta5/props/v_christmas_tree_15.rpf/xs3_v_christmas_tree_15.ytyp",
  ]),
  patchday27ng: Object.freeze([
    "x64/levels/gta5/_cityw/venice_01/venice_metadata.rpf/venice_metadata_008_strm.ytyp",
  ]),
  patchday2ng: Object.freeze([
    "x64/levels/gta5/props/v_ng_proppatch_01.rpf/v_ng_proppatch_01.ytyp",
  ]),
});
