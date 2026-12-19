/*
 * Что в магазине — товар (слово владельца 14.12.2026: «убирается абсолютно всё, что продаётся»).
 *
 * Слои магазинов собираются у игрока из его же файлов игры: из модели вычёркиваются сетки,
 * чья текстура — товар (`packages/rage-drawable/model-strip.js`), а полки, стойки, вешалки,
 * вывески, плакаты, свет и кассы остаются как в игре. Здесь — только правило «какая
 * текстура товар»; файлов Rockstar ни в коде, ни в поставке нет. Опись слоя
 * (`resources/optimization/inventory.json`) хранит эти правила рядом с файлами, а
 * `scripts/prepare-shelf-strip.mjs` собирает её из игры и печатает отчёт по каждому файлу.
 *
 * Правило — `{ match, minVertices?, maxVertices? }`: `match` — регулярное выражение по названию цветовой
 * текстуры сетки (без учёта регистра), `minVertices` — сетки мельче остаются (одна и та же
 * серая текстура — и рубашка, и зеркало на стене), `maxVertices` — сетки крупнее остаются (та же
 * хромовая текстура у замков сумки и у каркаса стойки: стойка в тысячу вершин — постройка).
 *
 * Тени-прокси (`SHELF_SHADOW_PROXY`): в одной геометрии десятки плоских теней отдельных
 * вещей — на стенах тёмные пятна там, где висели куртки. Мелкие связные куски вычёркиваются
 * вместе с вещами, большие (стены, пол, полки) остаются.
 */

/** Правила текстур-товара: все магазины сразу, названия не пересекаются с постройкой. */
export const SHELF_GOODS_TEXTURES = Object.freeze([
  // 24/7, заправки, алкомаркеты: полки с едой, холодильники, журналы, коробки
  {
    match:
      "^gz_v_247_(plastictray(02)?|foodlabels\\d+(_s)?|popcans|popbottles|cleanproduct|sunlotions|ketchup|pharm|batterypack|frozenfood|yogsjuice|mags\\d*|newspapers\\w*|egochaser|donutstand|boxes|boxredwood|boxsprunk|crates|fruitcrate)$",
  },
  { match: "^gz_v_347_fruit$" },
  { match: "^gz_v_fa_(bread|cereals)$" },
  { match: "^gz_v_ml_(chips|beerbox\\w+|cardboard|choc\\w+|lotterytkts)$" },
  { match: "^gz_v_tp_sexmag\\d+$" },
  { match: "^gz_v_gs_(greetcards|icecreams)$" },
  // Ammu-Nation: тёмные силуэты оружия на перфорированных стенах (наклейка «где висели стволы»)
  { match: "^gz_v_gc_weaponshapes$" },
  // Ponsonbys: сумка с хромовыми замками на стеклянных полках (у витринных баз и скоб текстуры те же, но сеток мельче)
  { match: "^Prop_Base_black_02$", minVertices: 200 },
  // (хром Prop_chrome_64 — и каркас стойки открыток лотка Binco в 1658 вершин: он остаётся, иначе у модели пропадает весь верхний уровень и игра падает при входе в магазин, стенд 14.12.2026)
  { match: "^Prop_chrome_64$", minVertices: 300, maxVertices: 1000 },
  // уличные лотки (Венис): майки на рейках, брюки на вешалках, шляпы и кепки, платье на манекене, тарелки, бонги в витрине
  {
    match:
      "^Prop_(T_Shirt_Blank|CHEAPOcombt01|MEDslacks03|Hat_combo_01|cap_01|dress_disp2|Bong_Gen_01|plates_01_Renamed)$",
  },
  // автомат с жвачкой: шарики в стекле (у prop_gumball_03 это отдельная текстура, корпус остаётся)
  { match: "^prop_gumball_sweets_d$" },
  // открытки на стойке уличного лотка
  { match: "^prop_postcard$" },
  // майки на стойках и полках уличных лотков (Венис): доска остаётся, майки уходят
  { match: "^prop_tshirt_combo_\\d$" },
  { match: "^prop_t(_)?shirt(s)?_(shelf_1|row_03\\w*|02[bc])$" },
  { match: "^gz_v_ml_cigarettes$", minVertices: 16 },
  { match: "^prop_barbottels_01$" },
  {
    match:
      "^km_v_(fridgebottle|\\w*bottle\\w*|beer\\w+|litebeer|vodka\\w*|whiskey\\w*|brandy|cardiaque|tequilya|rumbottle|cherenkov\\d*|\\w*wine\\w*|redplonk|whiteplonk|roseplonk|cavabottle)$",
  },
  { match: "^rsn_os_v_beer\\w+$" },
  // Binco, Discount: одежда, сумки, коробки
  { match: "^gz_v_cl_(low_\\w+|bags|boxes|clothes\\w*)$" },
  { match: "^gz_cl_lowbriefsign$" },
  // Suburban: одежда, коробки с обувью, духи
  {
    match:
      "^gz_v_cl_(mid(frank|mich|trev)\\d+|midhoodies|subboxes01|fragrances)$",
  },
  // Suburban: плоский снимок настенной витрины (`v_52_wallproxy`): куртки на сетке и ряд вешалок. Сам стенд и вещи убраны, а снимок
  // остаётся и показывает их плоскими (16.12.2026, кадры «после»)
  { match: "^gz_v_cl_midwallproxy$" },
  { match: "^gz_v_gray64$", minVertices: 100 },
  // Ponsonbys: костюмы, обувь, мелочь витрин, сумки, коробки, парфюм, очки, часы
  {
    match:
      "^(suit2bot|suit2atop|reefer|suitjacket|suitroosers|sweater1|franklinsuitjack|franklinsuitrous|km_franklinsuitjack1|km_v_ps_trench)$",
  },
  {
    match:
      "^km_v_ps_(suit2top|socks1|pants|wallet|bag0\\d|tissue|toiletbag|fringe\\w*)$",
  },
  { match: "^km_ps_shoe\\w*$|^km_v_ps_shoe\\w*$|^km_ps_shoes\\d+$" },
  { match: "^km_v_f_underwear$" },
  {
    match:
      "^km_v_(luxury_sport|smartcasual|accessory1|m_outerwear|t_outerwear|suitjackets|t_lux_knit|fknitwear\\d*|ps_jacket01)$",
  },
  {
    match:
      "^km_v_(ps_gloves1|ps_scarf|ps_tablet\\w*|ps_tiepin|ps_silks|ps_ties|ps_menmag1|ps_toiletries|r_perfume\\w*)$",
  },
  {
    match:
      "^km_v_ps_(scarf|gloves1|tabletcover|tiepin|silks|ties|menmag1|toiletries)$",
  },
  {
    match:
      "^km_(v_)?ps_(scarf|gloves1|tabletcover|tiepin|silks|ties|menmag1|toiletries|handbag\\w*)$",
  },
  { match: "^km_ah_ponsbag$" },
  { match: "^v_ret_ps_box_\\d+$" },
  { match: "^km_v_ponsbyshades$" },
  { match: "^p_watches_\\w+$" },
  { match: "^prop_glasses_(combo\\w*|lod2)$" },
  { match: "^prop_(lotion_0\\d|bucketspade)$" },
  // Ammu-Nation: оружие, патроны, снаряжение, одежда, спальники, ножи, кружки
  {
    match:
      "^gz_v_gc_(weapons\\d?|bulletbox\\d+|ammobox\\d+|gunmags|boots|mug01|gasmask|knifecases|knifehandles|earprotect|tshirt\\d+|overalls|sleepbag\\d?|ab_sleepbag\\d|sunshades)$",
  },
  {
    match:
      "^gz_v_gc_(clothes|sunglasses(gz_v_gc_sunglasses_a)?|rpg|rpgrocket|wallglock)$",
    minVertices: 40,
  },
  { match: "^gz_v_tp_cardbox01$" },
  {
    match:
      "^(prop_box_ammo07a|prop_box_guncase_0\\da|prop_box_guncase_01b|shell_d)$",
  },
]);

/**
 * Картинки вещей на самих текстурах (слово владельца 14.12): на лотках Венис-бич одежда, очки,
 * открытки и доски — не модели, а картинки на щитах (`im_vb1_29_shop01`, одна текстура-лист
 * на все лотки). Текстура перерисовывается на месте: щит остаётся пустым фоном, вырезные
 * стойки с вещами становятся прозрачными. Обычный и «+hi» словари — игра берёт второй вблизи.
 */
export const SHELF_BLANK_TEXTURES = Object.freeze([
  { match: "^im_vb1_29_shop01" },
]);
export const SHELF_BLANK_FILES = Object.freeze([
  {
    name: "vb_29.ytd",
    at: "x64m.rpf:levels/gta5/_cityw/venice_01/vb_29.rpf/vb_29.ytd",
  },
  {
    name: "vb_29+hi.ytd",
    at: "x64m.rpf:levels/gta5/_cityw/venice_01/vb_29.rpf/vb_29+hi.ytd",
  },
]);

/**
 * Теневая карта Binco: запечённые тени курток и полок лежат пятнами в текстуре словаря комнаты
 * (`gz_v_cl_lowshadow`). Пятна стираются на месте, как в теневых картах-прокси; «+hi» — вблизи.
 * `cards` — две карточки стен (слэтвол с ярлыками и стена с полками), где тени вещей крупные и
 * срослись с краем карточки: прямоугольник `[x0, y0, x1, y1]` долями картинки, внутри всё, что
 * светлее поля, становится полем (`clearShadowCards`). Найдены по кадру «после» (14.12): тень
 * на слэтволе и на стене с полками оставалась кляксой.
 * Тот же словарь правит и «Ретекстур» (слой с ужатыми текстурами): в наборе, где включены оба, файл
 * один — у слоя «Ретекстур», а правка магазина ложится на него (`mergeSharedFiles`).
 */
export const SHELF_SHADOW_TEXTURES = Object.freeze([
  {
    match: "^gz_v_cl_lowshadow$",
    cards: [
      [0.582, 0.5, 0.705, 0.988],
      [0.717, 0.619, 0.844, 0.764],
    ],
  },
]);
export const SHELF_SHADOW_TEXTURE_FILES = Object.freeze([
  {
    name: "v_51_v_clothlo2_txd.ytd",
    at: "x64h.rpf:levels/gta5/interiors/v_int_51.rpf/v_51_v_clothlo2_txd.ytd",
  },
  {
    name: "v_51_v_clothlo2_txd+hi.ytd",
    at: "x64h.rpf:levels/gta5/interiors/v_int_51.rpf/v_51_v_clothlo2_txd+hi.ytd",
  },
]);

/** Тени-прокси: файлы и размер мелких теней, которые уходят вместе с вещами. */
export const SHELF_SHADOW_PROXY = Object.freeze({
  files: Object.freeze([
    "v_52_shadowmap.ydr",
    "v_51_v_shadowmap.ydr",
    "v_51_v_shadowmap2.ydr",
    "v_22_shopshadow.ydr",
    "v_22_shadowmap.ydr",
    "v_7_shadowclub.ydr",
    "v_7_shadowshop.ydr",
    "v_7_shopshadow.ydr",
    "v_66_shadowmap.ydr",
    "v_66_shadowmap2.ydr",
    "v_68_shadowmap.ydr",
    "v_68_shadowmap2.ydr",
    "v_68_shadowmap3.ydr",
    "v_68_donutshadow.ydr",
    "v_53_shadwalls.ydr",
  ]),
  /** Кусок связных треугольников мельче этого (в метрах и вершинах) — тень вещи. */
  maxSize: 1.5,
  maxVertices: 16,
});

/** Модели, которые целиком — товар и не бывают нужны без него: пустая модель вместо файла. */
export const SHELF_GOODS_MODELS = Object.freeze([
  "prop_champ_01a.yft",
  "prop_whiskey_bottle.yft",
  "prop_bottle_cognac.yft",
  "beerrow_local.yft",
  "beerrow_world.yft",
  "spiritsrow.yft",
  "vodkarow.yft",
  "winerow.yft",
  "prop_beer_am.yft",
  // бары (Yellow Jack Inn и другие, слово владельца 14.12: «убирается всё, что продаётся»): бутылки на полках и стойках
  "prop_beer_amopen.yft",
  "prop_beer_bar.yft",
  "prop_beer_blr.yft",
  "prop_beer_bottle.yft",
  "prop_beer_jakey.yft",
  "prop_beer_logger.yft",
  "prop_beer_logopen.yft",
  "prop_beer_patriot.yft",
  "prop_beer_pissh.yft",
  "prop_beer_pride.yft",
  "prop_beer_stz.yft",
  "prop_beer_stzopen.yft",
  "prop_beerdusche.yft",
  "prop_bottle_brandy.yft",
  "prop_bottle_macbeth.yft",
  "prop_bottle_richard.yft",
  "prop_cava.yft",
  "prop_champ_01b.yft",
  "prop_champ_cool.yft",
  "prop_champ_jer_01a.yft",
  "prop_champ_jer_01b.yft",
  "prop_cherenkov_01.yft",
  "prop_cherenkov_02.yft",
  "prop_cherenkov_03.yft",
  "prop_cherenkov_04.yft",
  "prop_plonk_red.yft",
  "prop_plonk_rose.yft",
  "prop_plonk_white.yft",
  "prop_rum_bottle.yft",
  "prop_tequila_bottle.yft",
  "prop_vodka_bottle.yft",
  "prop_wine_bot_01.yft",
  "prop_wine_bot_02.yft",
  "prop_wine_red.yft",
  "prop_wine_rose.yft",
  "prop_wine_white.yft",
  // хозяйственная канистра (BLOX) за стойкой бара — тоже товар (слово владельца 14.12)
  "prop_detergent_01b.ydr",
  // лоток с майками в Венисе: коробки с вещами целиком (стойки с майками — правилом текстур)
  "prop_tshirt_box_01.yft",
  "prop_tshirt_box_02.ydr",
  "prop_sock_box_01.yft",
  // картонные коробки со шляпами лотков и дисплей Ponsonbys целиком: после текстур от них остаются плоские листы и скобы
  "prop_hat_box_06.ydr",
  "prop_mat_box.ydr",
  // подставка с тарелками в Binco: после правила хрома до 1000 вершин от неё оставался бы один каркас — прежняя запись описи была пустой моделью
  "prop_plate_stand_01.ydr",
  "v_53_displayitems.ydr",
  // Ponsonbys, остатки после правила текстур (кадры «после» 14.12): подошвы туфель в задней витрине и основания
  // украшений на центральном столе — от них не остаётся ничего, кроме мелких кусков товара
  "v_53_shoes.ydr",
  "prop_jewel_02c.ydr",
  // серфборды и бугиборды на стойках лотка (на продажу или в прокат); доски-вывески и прибитые к стене (prop_venice_board_*) остаются
  "prop_surf_board_ldn_01.ydr",
  "prop_surf_board_ldn_02.ydr",
  "prop_surf_board_ldn_03.ydr",
  "prop_surf_board_ldn_04.ydr",
  "prop_boogbd_stack_01.yft",
  "prop_boogbd_stack_02.yft",
]);

/**
 * Правила по отдельным файлам сверх общих (14.12.2026, кадры «после» Ponsonbys): `goods` — ещё сетки-товар
 * только этого файла (текстура общая с мебелью, а здесь это головные уборы, манжеты и подошвы на подставках),
 * `pieces` — мелкие куски оснастки (текстура сетки, самый большой размер куска в метрах), от которой без вещей
 * остались одни штифты на пустом месте, `keep` — сетки, что в этом файле остаются вопреки общему списку:
 * на них стоит то, что не убирается. Ложатся в запись файла в описи как есть.
 *
 * Правило (19.12.2026): вещь и то, на чём она стоит, уходят вместе или остаются вместе. Что повисло, находит
 * `scripts/lib/shelf-support.mjs` (тест — `tests/shelf-support.game.js`).
 */
export const SHELF_FILE_RULES = Object.freeze({
  "v_53_clothesbits.ydr": Object.freeze({
    goods: Object.freeze([{ match: "^ah_clohipans2$" }]),
    /* Крючки вешалок: без пиджаков висят в воздухе. */
    pieces: Object.freeze([{ match: "^ah_shinymet$", maxSize: 0.26 }]),
  }),
  /* Витрины: вешалки без пиджаков висят в воздухе. */
  "v_53_windowdisplays.ydr": Object.freeze({
    goods: Object.freeze([{ match: "^km_v_ps_hanger$" }]),
  }),
  /* Ценники на убранной одежде. */
  "v_51_posters.ydr": Object.freeze({
    pieces: Object.freeze([
      { match: "^gz_v_cl_lowposters$", maxSize: 0.1 },
      { match: "^gz_v_cl_posters02$", maxSize: 0.16 },
    ]),
  }),
  /* Ценник винного на убранном штабеле. */
  "v_10_price_note.ydr": Object.freeze({
    goods: Object.freeze([{ match: "^ah_liquorpricenote$" }]),
  }),
  /* Коробки в подсобке тира остаются: на них лежат папки и бумаги, и за ними можно укрыться. */
  "v_7_officestuff.ydr": Object.freeze({
    keep: Object.freeze([{ match: "^gz_v_tp_cardbox01$" }]),
  }),
  /* Штыри под убранными наушниками. */
  "v_7_recposters.ydr": Object.freeze({
    goods: Object.freeze([{ match: "^gz_v_ct_metal01_256$" }]),
  }),
  "v_53_cglassshalves.ydr": Object.freeze({
    goods: Object.freeze([{ match: "^prop_dummy_01$" }]),
    pieces: Object.freeze([
      { match: "^mh_v_com_plasticwhite_d$", maxSize: 0.4 },
    ]),
  }),
});

/**
 * Модели, которые слой берёт не из сцен магазинов, а из архивов барных и уличных вещей:
 * место в игре одно на каждую папку. Бутылки уходят целиком (`SHELF_GOODS_MODELS`), корпуса —
 * холодильники и держатели бутылок баров, стойки и полки с майками — теряют только товар
 * (сетки с текстурами из `SHELF_GOODS_TEXTURES`), остальное остаётся как в игре.
 */
export const SHELF_OUTSIDE_DIRS = Object.freeze({
  bar: "x64i.rpf:levels/gta5/props/commercial/v_bar.rpf/",
  sports: "x64i.rpf:levels/gta5/props/recreational/v_sports.rpf/",
  fastfood: "x64c.rpf:levels/gta5/props/commercial/v_fastfood.rpf/",
});
const BAR_FILES = [
  ...SHELF_GOODS_MODELS.filter((name) =>
    /^prop_(beer_|beerdusche|bottle_(brandy|macbeth|richard)|cava|champ_(01b|cool|jer)|cherenkov|plonk|rum_bottle|tequila_bottle|vodka_bottle|wine_(bot|red|rose|white))/.test(
      name,
    ),
  ),
  "prop_bar_fridge_01.ydr",
  "prop_bar_fridge_02.ydr",
  "prop_bar_fridge_03.ydr",
  "prop_bar_fridge_04.ydr",
  "prop_optic_jd.yft",
  "prop_optic_rum.yft",
  "prop_optic_vodka.yft",
];
const SPORTS_FILES = [
  "prop_tshirt_box_01.yft",
  "prop_tshirt_box_02.ydr",
  "prop_sock_box_01.yft",
  "prop_postcard_rack.ydr",
  "prop_t_shirt_row_01.ydr",
  "prop_t_shirt_row_02.ydr",
  "prop_t_shirt_row_03.ydr",
  "prop_t_shirt_row_04.ydr",
  "prop_slacks_01.ydr",
  "prop_slacks_02.ydr",
  "prop_hat_box_01.ydr",
  "prop_hat_box_06.ydr",
  "prop_cap_row_02.ydr",
  "prop_mat_box.ydr",
  "prop_dress_disp_01.ydr",
  "prop_plate_stand_01.ydr",
  "prop_disp_cabinet_002.ydr",
  "prop_surf_board_ldn_01.ydr",
  "prop_surf_board_ldn_02.ydr",
  "prop_surf_board_ldn_03.ydr",
  "prop_surf_board_ldn_04.ydr",
  "prop_boogbd_stack_01.yft",
  "prop_boogbd_stack_02.yft",
  "prop_sglasses_stand_01.ydr",
  "prop_sglasses_stand_1b.yft",
  "prop_tshirt_shelf_1.ydr",
  "prop_tshirt_shelf_2.ydr",
  "prop_tshirt_shelf_2a.ydr",
  "prop_tshirt_shelf_2b.ydr",
  "prop_tshirt_shelf_2c.ydr",
  "prop_tshirt_stand_01.ydr",
  "prop_tshirt_stand_01b.ydr",
  "prop_tshirt_stand_02.ydr",
  "prop_tshirt_stand_04.ydr",
];
/** Файлы слоя вне сцен магазинов: `{ name, at }`, где `at` — место внутри архивов игры. */
export const SHELF_OUTSIDE_FILES = Object.freeze([
  ...BAR_FILES.map((name) => ({ name, at: SHELF_OUTSIDE_DIRS.bar + name })),
  ...SPORTS_FILES.map((name) => ({
    name,
    at: SHELF_OUTSIDE_DIRS.sports + name,
  })),
  /* Ценники Binco: в сценах магазинов этой модели нет, а одежда под ними убирается. */
  {
    name: "v_51_posters.ydr",
    at: "x64h.rpf:levels/gta5/interiors/v_int_51.rpf/v_51_posters.ydr",
  },
  {
    name: "prop_detergent_01b.ydr",
    at: `${SHELF_OUTSIDE_DIRS.fastfood}prop_detergent_01b.ydr`,
  },
]);

/** Закрытое ли это имя файла тенью-прокси. */
export const isShadowProxyFile = (name) =>
  SHELF_SHADOW_PROXY.files.includes(String(name));

/**
 * Вещи магазина, которые общие с домами и улицей (полотенца, коробки с обувью, бронежилеты-пикапы):
 * пустой моделью их со всей игры не снять (слово ведущей 14.12), поэтому прячутся в таблице
 * самого интерьера — у сущности дальность прорисовки 1 см. `mlo` — имя интерьера в файле типов,
 * `hide` — имена моделей. Файл типов кладётся в часть `part`.
 */
export const SHELF_MLO_HIDE = Object.freeze([
  {
    name: "v_int_51.ytyp",
    at: "x64h.rpf:levels/gta5/interiors/v_int_51.rpf/v_int_51.ytyp",
    part: "shelf-binco",
    mlo: "v_clotheslo",
    hide: Object.freeze([
      "prop_ftowel_01",
      "prop_ftowel_07",
      "prop_ftowel_08",
      "prop_ftowel_10",
      "v_res_fa_shoebox1",
      "v_res_fa_shoebox2",
      "v_res_fa_shoebox3",
      "v_res_fa_shoebox4",
      "prop_beach_lilo_01",
    ]),
  },
  {
    name: "v_int_53.ytyp",
    at: "x64h.rpf:levels/gta5/interiors/v_int_53.rpf/v_int_53.ytyp",
    part: "shelf-ponsonbys",
    mlo: "v_clotheshi",
    hide: Object.freeze(["prop_attache_case_01"]),
  },
  {
    name: "v_int_22.ytyp",
    at: "x64h.rpf:levels/gta5/interiors/v_int_22.rpf/v_int_22.ytyp",
    part: "shelf-guns",
    mlo: "v_gun2",
    hide: Object.freeze([
      "prop_armour_pickup",
      "prop_bodyarmour_02",
      "prop_bodyarmour_03",
      "prop_bodyarmour_04",
      "prop_bodyarmour_05",
    ]),
  },
  /* Тот же магазин на Adams Apple: интерьер `v_gun` (`v_int_7`), сцена `ammurange`, свой файл типов. */
  {
    name: "v_int_7.ytyp",
    at: "x64h.rpf:levels/gta5/interiors/v_int_7.rpf/v_int_7.ytyp",
    part: "shelf-guns",
    mlo: "v_gun",
    hide: Object.freeze([
      "prop_armour_pickup",
      "prop_bodyarmour_02",
      "prop_bodyarmour_03",
      "prop_bodyarmour_04",
      "prop_bodyarmour_05",
    ]),
  },
]);
