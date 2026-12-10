/*
 * «Интерьеры серверов»: что показывает полка (решение ведущей 27.11.2026, условие владельца «как в нашей мастерской»). Только готовое: интерьеры, чей набор уже лежит на
 * сервере выдачи, проверен нами в редакторе и у которых есть обложка. Остальные из реестра полка не показывает: они в альфе открылись бы отказом «набора нет на сервере».
 * Плитка проекта показывается, только если в нём есть хоть один готовый интерьер (GTA 5 RP и Nova RP пока скрыты).
 * Список растёт с каждой партией наборов, которую выкладывает ведущая: ключ — `<проект>:<пак>`. Сторож `server-interiors-ready.test.js`: у каждого ключа есть запись реестра
 * с `display: "show"` и обложка.
 */

export const SERVER_INTERIORS_READY = Object.freeze([
  "majestic:mj_cazino_new",
  "majestic:mj_casino_addition",
  /* Первая партия (28.11.2026): сервер отдаёт с 11:49, проверены в редакторе «внутри», помещения названы, обложки есть. */
  "majestic:cs1_16_bcso",
  "majestic:mj_lspd",
  "majestic:map_carshow",
  "majestic:map_garage_100",
  "majestic:majestic_garage2_4",
  "majestic:majestic_garage2_6",
  "majestic:map_l_garage_10",
  "majestic:map_l_gcity_garage_5",
  "majestic:map_l_gse_garage_5",
  "majestic:fr_taxi_company",
  "majestic:map_auction",
  "majestic:map_diner",
  "majestic:ch1_ammo_room",
  "majestic:qnx_wweapon",
  "majestic:map_mining",
  /* Включены на сервере выдачи 28.11 (19 паков Majestic): кадры редактора целы, сухой план «ок», обложки есть. */
  "majestic:map_fib",
  "majestic:tk_mj_hosp_sherif",
  /* Включены на сервере выдачи 29.11: армейская база и база банды; у обоих на плитке подпись «Не показано N вещей», обложки есть. */
  "majestic:map_army",
  "majestic:map_families",
  /* GTA 5 RP, первая партия (28.11.2026): наборы включены, проверены в редакторе «внутри», помещения названы, обложки есть. */
  "gta5rp:gta5rp_casino",
  "gta5rp:gta5rp_int_army",
  "gta5rp:gta5rp_int_auction",
  "gta5rp:gta5rp_car_showroom",
  "gta5rp:gta5rp_int_bin_coffee_shop",
  "gta5rp:gta5rp_int_custom_weapons_store",
  "gta5rp:gta5rp_int_ocean_biker_bar",
  "gta5rp:gta5rp_int_paleto_bay_fire_station",
  "gta5rp:gta5rp_int_sheriff_los_santos",
  /* GTA 5 RP, партии 2 и 3 (29.11.2026): сервер отдаёт, проверены в редакторе «внутри», помещения названы, обложки есть. */
  "gta5rp:gta5rp_int_gym_a",
  "gta5rp:gta5rp_int_gym_b",
  "gta5rp:gta5rp_int_los_santos_church",
  "gta5rp:gta5rp_int_secret_goods_store",
  "gta5rp:gta5rp_int_building_construction",
  "gta5rp:gta5rp_int_veterinary_center",
  "gta5rp:gta5rp_int_garages",
  "gta5rp:gta5rp_int_mansions",
  "gta5rp:gta5rp_2025_camper",
  "gta5rp:gta5rp_common",
  "gta5rp:gta5rp_commercial",
  "gta5rp:gta5rp_local_room",
  /* GTA 5 RP, неполные паки (29.11.2026): сервер отдаёт; не хватает считаных вещей, на плитке и в редакторе — подпись «Не показано N вещей». */
  "gta5rp:gta5rp_int_driving_school",
  /* Магазин люксовой одежды (gta5rp_int_luxury_clothing_store) снят 30.11: в потолке открытый проём на улицу, окно за ним ничего не рисует — вернуть после задачи «мир за порталами» или пересборки наборов. */
  "gta5rp:gta5rp_int_sandy_hospital",
  "gta5rp:gta5rp_int_italian_mafia",
  "gta5rp:gta5rp_int_weazel_news",
  /* Вечерняя пачка 29.11.2026: сервер отдаёт; с подписью «Не показано N вещей», у тюрьмы одно помещение из семи скрыто. */
  "gta5rp:gta5rp_prison",
  "gta5rp:gta5rp_int_gang_house_a",
  "gta5rp:gta5rp_int_los_santos_hospital",
  "gta5rp:gta5rp_int_armenian_mafia",
  "gta5rp:gta5rp_int_gang_house_b",
  "gta5rp:gta5rp_int_yakudza_hq",
  "gta5rp:gta5rp_epsilon",
  /* Вечерняя выдача 30.11.2026: сервер отдаёт все 21 набор; проверены в редакторе «внутри», помещения названы, обложки есть. */
  "gta5rp:gta5rp_int_bahama_club",
  "gta5rp:gta5rp_int_spectrum",
  "gta5rp:gta5rp_int_ls_biker_bar",
  "gta5rp:gta5rp_int_houses",
  "majestic:g_hayes",
  "majestic:int_qnxwn",
  "majestic:map_pillbox",
  "majestic:artex_hospital",
  "majestic:qnx_standup",
  "majestic:rivage",
  "majestic:map_vagos",
  "majestic:mj_mansion_rep",
  "majestic:map_armenian_mafia",
  "majestic:80s_bagama",
  "majestic:garage_14",
  "majestic:mj_mh_garage16_mlo",
  "majestic:ch1_01_fr_church",
  "majestic:q_rancho_full",
  "majestic:map_callisto",
  "majestic:ch1_01_tcmain",
  "majestic:mj_location_marabunta",
]);

/** Ключ готовности записи реестра: `<проект>:<пак>`. */
export const readyKeyOf = (interior) =>
  `${interior?.project}:${interior?.pack}`;

/** Интерьер готов к показу на полке. */
export const isReadyInterior = (interior) =>
  SERVER_INTERIORS_READY.includes(readyKeyOf(interior));

/** В проекте есть хоть один готовый интерьер. */
export const projectHasReady = (project) =>
  SERVER_INTERIORS_READY.some((key) => key.startsWith(`${project}:`));
