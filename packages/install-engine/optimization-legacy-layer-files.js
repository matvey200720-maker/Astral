import { OPTIMIZATION_LAYER_FILES } from "./optimization-layer-files.js";

/*
 * Файлы прежних цельных слоёв (до разреза 13.12.2026): наборы старых версий называют `lawn-grass`, `litter-large`,
 * `shelf-goods`, и движок обязан их узнавать. Это те же файлы, что у частей (совпадение с
 * `OPTIMIZATION_LEGACY_LAYERS` держит тест), плюс снятые: шесть из разреза и всё, что не товар (свет, вывески,
 * прилавки, плакаты, пятна, мебель, мелочь на прилавке, вид зданий издали; 14.12.2026); у «shelf-goods» список
 * лишь разрешает имена. Точный прежний состав —
 * `tests/fixtures/optimization-legacy-layer-files.json`.
 */
const PARTS = {
  "lawn-grass": ["lawn-city", "lawn-hills", "lawn-country"],
  "litter-large": ["litter-bins", "litter-bags"],
  "shelf-goods": [
    "shelf-store",
    "shelf-gas",
    "shelf-liquor",
    "shelf-binco",
    "shelf-suburban",
    "shelf-ponsonbys",
    "shelf-guns",
  ],
};
/*
 * Прежний состав «shelf-goods» целиком: наборы старых версий называют любой из этих файлов, даже если часть
 * магазина его теперь не везёт (в нём нет товара) или правит по месту (из него вычёркивается товар, 14.12.2026).
 */
const names = (text) => text.trim().split(/\s+/);
const LEGACY = {
  "shelf-goods": names(`
ch1_01_liquorstore_slod_children.ydd
ch1_06c_gasstationslod_children.ydd
ch1_12_247_slod_children.ydd
cs2_01_gasstationslod_children.ydd
cs2_11_247_slod_children.ydd
cs4_02_247_slod_children.ydd
cs4_10_247_slod_children.ydd
cs6_01_247_slod_children.ydd
hw1_02_247_slod_children.ydd
id2_16_liquorstore_slod_children.ydd
id2_21_b_emissive_slod_children.ydd
int_retail.ytyp
kt1_11_68_gasstationslod_children.ydd
prop_bar_beerfridge_01.ydr
prop_box_ammo07a.ydr
prop_box_ammo07b.ydr
prop_box_guncase_01a.ydr
prop_box_guncase_02a.ydr
prop_box_guncase_03a.ydr
prop_gumball_01.yft
prop_gumball_02.yft
prop_gumball_03.yft
prop_jewel_02c.ydr
prop_sewing_machine.ydr
prop_sglasses_stand_02.ydr
prop_sglasses_stand_02b.ydr
prop_sglasses_stand_03.ydr
prop_venice_counter_04.ydr
sc1_03_247_slod_children.ydd
sc1_21_gasstationslod_children.ydd
v_10_boozeprices.ydr
v_10_liquor_counter.ydr
v_10_liquorbits1.ydr
v_10_liquorcellarbits.ydr
v_10_liquorporn.ydr
v_22_bullets.ydr
v_22_merch01.ydr
v_22_wallguns.ydr
v_37_hd_detail.ydr
v_37_hd_detail_front.ydr
v_37_hd_furn.ydr
v_37_hd_furndr.ydr
v_38_cabinet01.ydr
v_38_sink.ydr
v_49_tat2stuff.ydr
v_51_bench.ydr
v_51_briefsbox.ydr
v_51_clothes04.ydr
v_51_clothing01.ydr
v_51_clothing02.ydr
v_51_clothing03.ydr
v_51_clothing04.ydr
v_51_clothing05.ydr
v_51_clothing06.ydr
v_51_clothing07.ydr
v_51_clothing08.ydr
v_51_counter.ydr
v_51_det_back.ydr
v_51_masks.ydr
v_51_masks01.ydr
v_52_cashcount.ydr
v_52_clothing01.ydr
v_52_clothing013.ydr
v_52_clothing02.ydr
v_52_clothing04.ydr
v_52_clothing05.ydr
v_52_clothing07.ydr
v_52_clothing08.ydr
v_52_clothing09.ydr
v_52_clothing12.ydr
v_52_det003.ydr
v_52_detail4.ydr
v_52_displayfront.ydr
v_52_pendant_light2.ydr
v_52_pendant_lights.ydr
v_52_puffa.ydr
v_52_shirts.ydr
v_52_shoeboxes2.ydr
v_52_trouserdisp.ydr
v_52_varsity.ydr
v_52_vent_det01.ydr
v_53_clothesbits.ydr
v_53_counterdressing.ydr
v_53_displaycases.ydr
v_53_displayitems.ydr
v_53_displayitems01.ydr
v_53_menmags.ydr
v_53_menmags01.ydr
v_53_pantsshelf.ydr
v_53_window_access1.ydr
v_53_windowdisplays.ydr
v_66_backrmskirt.ydr
v_66_backrmstuff.ydr
v_66_counter.ydr
v_66_fridge.ydr
v_66_lamps.ydr
v_66_posters.ydr
v_66_posters2.ydr
v_66_shopstains.ydr
v_68_backrmskirt.ydr
v_68_backrmstuff.ydr
v_68_counter.ydr
v_68_donuts.ydr
v_68_fridgedrinks.ydr
v_68_fridgefood.ydr
v_68_mags.ydr
v_68_posters.ydr
v_68_shopstains.ydr
v_68_toiletstuff.ydr
v_7_handguns.ydr
v_7_merchandise.ydr
v_7_rectables.ydr
v_7_shirts.ydr
v_7_wallguns.ydr
v_bar.ytyp
v_fastfood.ytyp
v_ilev_gc_grenades.ydr
v_ilev_gc_handguns.ydr
v_ilev_gc_weapons.ydr
v_ret_247_donuts.yft
v_ret_247_lottery.yft
v_ret_247shelves01.yft
v_ret_247shelves02.yft
v_ret_247shelves03.yft
v_ret_247shelves04.yft
v_ret_247shelves05.yft
v_ret_gc_ammo2.ydr
v_ret_gc_ammo3.ydr
v_ret_gc_ammo5.ydr
v_ret_gc_bootdisp.yft
v_ret_gc_bullet.ydr
v_ret_gc_calc.ydr
v_ret_gc_cup.ydr
v_ret_gc_folder1.ydr
v_ret_gc_folder2.ydr
v_ret_gc_knifehold1.ydr
v_ret_gc_knifehold2.ydr
v_ret_gc_mags.yft
v_ret_gc_mugdisplay.yft
v_ret_gc_pen1.ydr
v_ret_gc_pen2.ydr
v_ret_gc_phone.ydr
v_ret_gc_scissors.ydr
v_ret_gc_staple.ydr
v_ret_gc_tv.yft
v_ret_ml_fridge.ydr
v_ret_ml_liqshelfc.yft
v_ret_ps_bag_01.ydr
v_ret_ps_bag_02.ydr
v_ret_ps_box_01.ydr
v_ret_ps_box_02.ydr
v_ret_ps_box_03.ydr
v_ret_ps_carrier01.ydr
v_ret_ps_carrier02.ydr
v_ret_ps_cologne.ydr
v_ret_ps_cologne_01.ydr
v_ret_ps_pot.ydr
v_ret_ps_tissue.ydr
v_ret_ps_toiletbag.ydr
v_ret_ps_toiletry_01.yft
v_ret_ps_toiletry_02.ydr
`),
};

/* Части и прежний состав; имя не повторяется. */
export const OPTIMIZATION_LEGACY_LAYER_FILES = Object.freeze(
  Object.fromEntries(
    Object.entries(PARTS).map(([id, parts]) => {
      const named = parts.flatMap((part) => OPTIMIZATION_LAYER_FILES[part]);
      const inParts = new Set(named);
      return [
        id,
        Object.freeze([
          ...named,
          ...(LEGACY[id] || []).filter((name) => !inParts.has(name)),
        ]),
      ];
    }),
  ),
);
