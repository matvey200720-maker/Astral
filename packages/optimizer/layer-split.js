/*
 * Разрез прежних цельных слоёв «Удаления объектов» (13.12.2026).
 *
 * Слои `shelf-goods` (161 файл), `litter-large` (36) и `lawn-grass` (281) лежали
 * в описи одним куском: человек не мог убрать только газоны за городом или только
 * товары в оружейных. Тот же набор файлов теперь разложен по частям:
 *
 *   shelf-goods  → семь магазинов (`shelf-store`, `shelf-gas`, `shelf-liquor`,
 *                  `shelf-binco`, `shelf-suburban`, `shelf-ponsonbys`, `shelf-guns`);
 *                  парикмахерские и тату (`shelf-barber`) не едут вовсе: в них
 *                  товара нет, одна мебель, раковины и мелочь;
 *   litter-large → `litter-bins` (урны) и `litter-bags` (мешки, картон, тележки);
 *   lawn-grass   → `lawn-city`, `lawn-hills`, `lawn-country` (по папке карты в игре).
 *
 * Правила — здесь, в одном месте: ими пользуются и `scripts/prepare-optimization-layers.mjs`
 * (пересборка описи из папки модов даёт тот же разрез), и тесты (сумма частей равна
 * прежнему слою без исключённых файлов). Файлы-полезные нагрузки (`source`) остаются
 * в прежних папках `resources/optimization/<прежний слой>/` — разрезается опись, а не
 * байты, поэтому sha256 и оригиналы игры (`base`) те же.
 *
 * Файлы из `resources/optimization/shelf-goods/`, которых в описи больше нет, убраны; кроме
 * `v_bar.ytyp`: его читает тест чужой зоны (`tests/place-isolation.test.js`) как образец типа.
 *
 * Что не едет в части и почему:
 *   — три файла не легче оригинала игры (мод пересохранил их без упрощения) — они
 *     ничего не убирали, поэтому нигде не нужны;
 *   — три типа (`int_retail.ytyp`, `v_fastfood.ytyp`, `v_bar.ytyp`) нельзя разрезать по
 *     магазинам: один тип — все магазины сразу, а `v_bar` ещё и бары, которые не
 *     трогаем. Товары, которые они убирали, убираются теперь «пустыми» моделями тех же
 *     имён (`SHELF_EMPTIED_MODELS`): модель остаётся в игре, но без геометрии.
 */

import { OPTIMIZATION_LEGACY_LAYERS } from "./layer-ids.js";

/**
 * Файлы, которых слой не везёт. Правило владельца и ведущей (14.12.2026): в магазине уходит только товар,
 * всё остальное остаётся как в игре — свет, вывески, плакаты, пятна, прилавки, мебель, раковины, автоматы,
 * мелочь на прилавке и вид зданий издали.
 *   — первые три не легче оригинала игры (мод пересохранил их без упрощения);
 *   — следующие семь убраны из Suburban: трубы и вентиляция под потолком, подвесные светильники,
 *     неоновая вывеска, логотип на полу, тёмные пятна на стенах, витринные накладки, касса;
 *   — остальные — то же самое в других магазинах и вид зданий 24/7, заправок и алкомаркетов издали
 *     (`*slod_children.ydd`: это упрощение здания снаружи, а не товара).
 * Парикмахерские и тату исключены целиком: товара в них нет.
 */
export const SHELF_EXCLUDED_FILES = Object.freeze([
  // Не легче оригинала
  "v_10_liquor_counter.ydr",
  // Suburban
  "v_52_det003.ydr",
  "v_52_detail4.ydr",
  "v_52_pendant_lights.ydr",
  "v_52_vent_det01.ydr",
  // Вид зданий издали (24/7, заправки, алкомаркеты)
  "ch1_01_liquorstore_slod_children.ydd",
  "ch1_06c_gasstationslod_children.ydd",
  "ch1_12_247_slod_children.ydd",
  "cs2_01_gasstationslod_children.ydd",
  "cs2_11_247_slod_children.ydd",
  "cs4_02_247_slod_children.ydd",
  "cs4_10_247_slod_children.ydd",
  "cs6_01_247_slod_children.ydd",
  "hw1_02_247_slod_children.ydd",
  "id2_16_liquorstore_slod_children.ydd",
  "id2_21_b_emissive_slod_children.ydd",
  "kt1_11_68_gasstationslod_children.ydd",
  "sc1_03_247_slod_children.ydd",
  "sc1_21_gasstationslod_children.ydd",
  // 24/7: прилавок, холодильник, лампы, плакаты, пятна, склад и подсобка, автоматы с жвачкой (шарики в prop_gumball_03 — товар, он в слое)
  "prop_gumball_01.yft",
  "prop_gumball_02.yft",
  "v_66_backrmskirt.ydr",
  "v_66_lamps.ydr",
  "v_66_posters.ydr",
  "v_66_shopstains.ydr",
  // Заправка: прилавок, плакаты, пятна, подсобка, санузел
  "v_68_backrmskirt.ydr",
  "v_68_backrmstuff.ydr",
  "v_68_counter.ydr",
  "v_68_posters.ydr",
  "v_68_shopstains.ydr",
  // Алкомаркет: холодильник бара, ценники
  "v_10_boozeprices.ydr",
  // Binco: скамья, прилавок, задняя стена
  // Ponsonbys: швейная машинка, витринные шкафы, оформление прилавка, оконные принадлежности
  "prop_sewing_machine.ydr",
  "v_53_displaycases.ydr",
  // Оружейные: стол, калькулятор, чашка, папки, ручки, телефон, ножницы, степлер, телевизор
  "v_7_rectables.ydr",
  "v_ret_gc_calc.ydr",
  "v_ret_gc_cup.ydr",
  "v_ret_gc_folder1.ydr",
  "v_ret_gc_folder2.ydr",
  "v_ret_gc_pen1.ydr",
  "v_ret_gc_pen2.ydr",
  "v_ret_gc_phone.ydr",
  "v_ret_gc_scissors.ydr",
  "v_ret_gc_staple.ydr",
  "v_ret_gc_tv.yft",
  // Парикмахерские и тату: мебель, раковина, шкаф, детали
  "v_37_hd_detail.ydr",
  "v_37_hd_detail_front.ydr",
  "v_37_hd_furn.ydr",
  "v_37_hd_furndr.ydr",
  "v_38_cabinet01.ydr",
  "v_38_sink.ydr",
  "v_49_tat2stuff.ydr",
]);

/** Типы, которые нельзя разрезать по магазинам: вместо них — пустые модели. */
export const SHELF_DROPPED_TYPES = Object.freeze([
  "int_retail.ytyp",
  "v_fastfood.ytyp",
  "v_bar.ytyp",
]);

/* Магазин по имени модели — по основе имени, без расширения. Порядок важен: первое совпадение. */
const SHELF_RULES = Object.freeze([
  [
    "shelf-store",
    (stem) =>
      /^v_66_/.test(stem) ||
      /^v_ret_247/.test(stem) ||
      /_247_slod_children$/.test(stem) ||
      /^prop_gumball_/.test(stem) ||
      stem === "id2_21_b_emissive_slod_children" ||
      stem === "prop_venice_counter_04",
  ],
  [
    "shelf-gas",
    (stem) => /^v_68_/.test(stem) || /gasstation_?slod_children$/.test(stem),
  ],
  [
    "shelf-liquor",
    (stem) =>
      /^v_10_/.test(stem) ||
      /^v_ret_ml_/.test(stem) ||
      /liquorstore_slod_children$/.test(stem) ||
      stem === "prop_bar_beerfridge_01" ||
      /^prop_bar_fridge_0[1-4]$/.test(stem) ||
      /^prop_optic_(jd|rum|vodka)$/.test(stem),
  ],
  [
    "shelf-binco",
    (stem) =>
      /^v_51_/.test(stem) ||
      stem === "v_int_51" ||
      /^prop_(tshirt_|t_shirt_row_|sock_box_|postcard_rack|surf_board_ldn_|boogbd_stack_|slacks_|hat_box_|cap_row_|mat_box|dress_disp_|plate_stand_|disp_cabinet_)/.test(
        stem,
      ) ||
      /^vb_29(\+hi)?$/.test(stem),
  ],
  ["shelf-suburban", (stem) => /^v_52_/.test(stem)],
  [
    "shelf-ponsonbys",
    (stem) =>
      /^v_53_/.test(stem) ||
      stem === "v_int_53" ||
      /^v_ret_ps_/.test(stem) ||
      /^prop_sglasses_stand_/.test(stem) ||
      stem === "prop_jewel_02c" ||
      stem === "prop_sewing_machine",
  ],
  [
    "shelf-guns",
    (stem) =>
      /^v_(7|22)_/.test(stem) ||
      stem === "v_int_22" ||
      stem === "v_int_7" ||
      /^v_ilev_gc_/.test(stem) ||
      /^v_ret_gc_/.test(stem) ||
      /^prop_box_ammo/.test(stem) ||
      /^prop_box_guncase_/.test(stem),
  ],
]);

const stemOf = (name) => String(name).replace(/\.[a-z]+$/i, "");

/**
 * Часть слоя для модели из списка «товар целиком» (`SHELF_GOODS_MODELS`): общие бутылки 24/7
 * едут со слоем 24/7, коробки с майками — с одеждой, остальные бутылки, пиво и ряды — с
 * алкомаркетом.
 */
export function shelfGoodsPartOf(name) {
  if (/^prop_(champ_01a|whiskey_bottle|bottle_cognac)\./.test(name))
    return "shelf-store";
  if (
    /^(prop_(tshirt_box_|sock_box_|surf_board_ldn_|boogbd_stack_|hat_box_|mat_box|plate_stand_))/.test(
      name,
    )
  )
    return "shelf-binco";
  if (/^(v_53_|prop_jewel_02c\.)/.test(name)) return "shelf-ponsonbys";
  return "shelf-liquor";
}

/** Магазин, которому принадлежит модель, или null. */
export function shelfLayerOf(name) {
  const stem = stemOf(name);
  return SHELF_RULES.find(([, test]) => test(stem))?.[0] ?? null;
}

/**
 * Модели, которые убирали типы `int_retail`, `v_fastfood`, `v_bar` и которых нет среди
 * файлов слоя: теперь они — пустые модели под своими именами, каждая в своём магазине.
 * Бары (`v_bar`, 137 моделей) не входят: их не трогаем.
 */
export const SHELF_EMPTIED_MODELS = Object.freeze({
  "shelf-store": Object.freeze([
    "v_ret_247_cigs",
    "v_ret_247_fruit",
    "v_ret_247_pharmbetta",
    "v_ret_247_pharmbox",
    "v_ret_247_pharmdeo",
    "v_ret_247_pharmstuff",
    "v_ret_247_sweetcount",
  ]),
  "shelf-gas": Object.freeze(["v_ret_gassweetcount", "v_ret_gassweets"]),
  "shelf-liquor": Object.freeze([
    "v_ret_ml_6bottles",
    "v_ret_ml_beeram",
    "v_ret_ml_beerbar",
    "v_ret_ml_beerben1",
    "v_ret_ml_beerbla1",
    "v_ret_ml_beerdus",
    "v_ret_ml_beerjak1",
    "v_ret_ml_beerlog1",
    "v_ret_ml_beerpis1",
    "v_ret_ml_beerpis2",
    "v_ret_ml_beerpride",
    "v_ret_ml_chips1",
    "v_ret_ml_chips2",
    "v_ret_ml_chips3",
    "v_ret_ml_chips4",
    "v_ret_ml_cigs",
    "v_ret_ml_cigs2",
    "v_ret_ml_cigs3",
    "v_ret_ml_cigs4",
    "v_ret_ml_cigs5",
    "v_ret_ml_cigs6",
    "v_ret_ml_methcigs",
    "v_ret_ml_methsweets",
    "v_ret_ml_sweet1",
    "v_ret_ml_sweet2",
    "v_ret_ml_sweet3",
    "v_ret_ml_sweet4",
    "v_ret_ml_sweet5",
    "v_ret_ml_sweet6",
    "v_ret_ml_sweet7",
    "v_ret_ml_sweet8",
    "v_ret_ml_sweet9",
    "v_ret_ml_sweetego",
  ]),
  "shelf-guns": Object.freeze(["v_ret_gc_gasmask"]),
});

/** Урны — одно, мешки, картон и тележки — другое. */
export function litterLayerOf(name) {
  const stem = stemOf(name);
  if (/^prop_bin_/.test(stem)) return "litter-bins";
  if (
    /^prop_rub_(binbag|cardpile)_/.test(stem) ||
    /^prop_skid_trolley_/.test(stem)
  )
    return "litter-bags";
  return null;
}

/**
 * Газон по папке карты, откуда игра берёт его карту травы: `_hills/cityhills_*` — холмы,
 * `_hills/country_*` — за городом, `_cityw`, `_citye` — город. Модели сорняков общие для всей
 * карты, поэтому лежат в городском слое и пропадают заодно и за городом — это сказано в описании.
 */
export function lawnLayerOf(file) {
  const where = String(file?.at || file?.base?.at || "");
  if (/\/_hills\/cityhills_/.test(where)) return "lawn-hills";
  if (/\/_hills\/country_/.test(where)) return "lawn-country";
  if (/\/_(cityw|citye)\//.test(where)) return "lawn-city";
  if (
    /\/props\/vegetation\//.test(where) &&
    /^prop_weed/.test(String(file?.name))
  )
    return "lawn-city";
  return null;
}

const RULES = Object.freeze({
  "shelf-goods": (file) => shelfLayerOf(file.name),
  "litter-large": (file) => litterLayerOf(file.name),
  "lawn-grass": lawnLayerOf,
});

/**
 * Раскладывает файлы прежних цельных слоёв по частям. `buckets` — рабочие ведёрки
 * `{ id: { files: [] } }`: прежние id в них опустошаются, новые заполняются (их заводит сама
 * функция). Возвращает, что отброшено: исключённые файлы, типы и всё, чему правила не нашли места
 * (это ошибка — файл не должен потеряться молча).
 */
export function splitLegacyBuckets(buckets) {
  const dropped = { excluded: [], types: [], unplaced: [] };
  for (const [legacyId, place] of Object.entries(RULES)) {
    const legacy = buckets[legacyId];
    if (!legacy) continue;
    const files = legacy.files;
    legacy.files = [];
    for (const file of files) {
      if (
        legacyId === "shelf-goods" &&
        SHELF_DROPPED_TYPES.includes(file.name)
      ) {
        dropped.types.push(file.name);
        continue;
      }
      if (
        legacyId === "shelf-goods" &&
        SHELF_EXCLUDED_FILES.includes(file.name)
      ) {
        dropped.excluded.push(file.name);
        continue;
      }
      const target = place(file);
      if (!target || !OPTIMIZATION_LEGACY_LAYERS[legacyId].includes(target)) {
        dropped.unplaced.push(`${legacyId}/${file.name}`);
        continue;
      }
      (buckets[target] ??= { files: [], skipped: [] }).files.push(file);
    }
  }
  return dropped;
}
