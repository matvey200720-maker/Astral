/*
 * Слой «добавлено Astral»: новое казино Majestic (`majestic/mj_cazino_new`)
 * Генерируется `scripts/server-interiors/extract-additions.mjs`; руками не править.
 * 6 колёс удачи, 22 покерных стола (16 в покерных залах, 6 в нишах VIP), 23 стола блэкджека (20 и 3 в нишах VIP), 18 рулеток и 80 автоматов.
 * Колёса и столы — модели самого набора (в помещениях набора они не расставлены: сервер ставит их скриптом), автоматы — штатные.
 * Места столов и автоматов сняты с запечённого света пола набора, VIP — по стенам ниш: `scripts/server-interiors/data/places-majestic-casino-new-v1.json`.
 * Не проверено в игре. Тип каждого автомата не известен (восемь штатных по кругу), места покерных и VIP — менее уверенные (у VIP по одному столу на нишу, тип стола угадан).
 * Позиция — в осях MLO (метры, как в .ytyp), поворот — кватернион x, y, z, w В ТОМ ВИДЕ, КАК ЕГО ЗАПИСЫВАТЬ В YTYP:
 * для угла θ вокруг Z это (0, 0, −sin θ/2, cos θ/2) — знак у ytyp обратный.
 * source: game — штатный архетип GTA V; pack — архетип определён в самом паке сервера.
 */
/* Комнаты каждого MLO (по имени типа) — сверка, что слой привязан к существующим. */
export const ADDITIONS_MAJESTIC_CASINO_NEW_V1_ROOMS = {
 "fr_mj_cas_shell_black_jack": [
  "limbo",
  "main",
  "high_r",
  "mid_r"
 ],
 "fr_mj_cas_shell_gambling_lobby": [
  "limbo",
  "lobby_g",
  "room2"
 ],
 "fr_mj_cas_shell_poker": [
  "limbo",
  "low1",
  "low2",
  "low3",
  "high1",
  "mid1"
 ],
 "fr_mj_cas_shell_roullet": [
  "limbo",
  "main_1",
  "high_r_1",
  "mid_r_1"
 ],
 "fr_mj_cas_vip_shell": [
  "limbo",
  "cor",
  "left_hall",
  "right_hall",
  "r4",
  "r5",
  "r6",
  "r7",
  "r8",
  "r9",
  "r10",
  "r11",
  "r12",
  "r13",
  "r14",
  "r15"
 ]
};

export const ADDITIONS_MAJESTIC_CASINO_NEW_V1 = [
 {
  "archetype": "fr_mj_cas_luckywheel",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -0.45,
   "y": 1.44,
   "z": -3.685
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0.90631,
   "w": 0.42262
  },
  "why": "Колесо на подставке: тот же поворот, +1,505 м вверх (центр кольца подсветки). Сервер ставит его скриптом."
 },
 {
  "archetype": "fr_mj_cas_luckywheel",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 0.12,
   "y": 0.92,
   "z": -3.685
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.42262,
   "w": 0.90631
  },
  "why": "Колесо на подставке: тот же поворот, +1,505 м вверх (центр кольца подсветки). Сервер ставит его скриптом."
 },
 {
  "archetype": "fr_mj_cas_luckywheel",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 0.49,
   "y": -8.51,
   "z": -10.665
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.89824,
   "w": 0.43951
  },
  "why": "Колесо на подставке: тот же поворот, +1,505 м вверх (центр кольца подсветки). Сервер ставит его скриптом."
 },
 {
  "archetype": "fr_mj_cas_luckywheel",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 8.98,
   "y": -1.34,
   "z": -10.615
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0.9472,
   "w": 0.32064
  },
  "why": "Колесо на подставке: тот же поворот, +1,505 м вверх (центр кольца подсветки). Сервер ставит его скриптом."
 },
 {
  "archetype": "fr_mj_cas_luckywheel",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 16.11,
   "y": -9.74,
   "z": -10.665
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0.94593,
   "w": 0.32437
  },
  "why": "Колесо на подставке: тот же поворот, +1,505 м вверх (центр кольца подсветки). Сервер ставит его скриптом."
 },
 {
  "archetype": "fr_mj_cas_luckywheel",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 17.37,
   "y": 5.99,
   "z": -10.685
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0.44305,
   "w": 0.8965
  },
  "why": "Колесо на подставке: тот же поворот, +1,505 м вверх (центр кольца подсветки). Сервер ставит его скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "mid_r_1",
  "position": {
   "x": 7.47,
   "y": 21.04,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.01745,
   "w": -0.99985
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "mid_r_1",
  "position": {
   "x": 1.82,
   "y": 17.72,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.5,
   "w": 0.86603
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "mid_r_1",
  "position": {
   "x": 13.12,
   "y": 17.44,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.52992,
   "w": -0.84805
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "mid_r_1",
  "position": {
   "x": 12.8,
   "y": 11.16,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.89101,
   "w": -0.45399
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "mid_r_1",
  "position": {
   "x": 2.21,
   "y": 10.91,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.87882,
   "w": 0.47716
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "main_1",
  "position": {
   "x": 15.58,
   "y": -0.4,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.35837,
   "w": -0.93358
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "main_1",
  "position": {
   "x": -1.3,
   "y": -1.1,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.37461,
   "w": 0.92718
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "high_r_1",
  "position": {
   "x": -19.09,
   "y": -3.42,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.20791,
   "w": 0.97815
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "high_r_1",
  "position": {
   "x": -12.8,
   "y": -3.57,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.30902,
   "w": -0.95106
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "main_1",
  "position": {
   "x": 7.52,
   "y": -4.87,
   "z": -4.49
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -1,
   "w": 0
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "main_1",
  "position": {
   "x": 3.08,
   "y": -8.88,
   "z": -4.49
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70711,
   "w": -0.70711
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "high_r_1",
  "position": {
   "x": -22.69,
   "y": -9.11,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.69466,
   "w": 0.71934
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "main_1",
  "position": {
   "x": 11.94,
   "y": -9.27,
   "z": -4.49
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70711,
   "w": 0.70711
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "main_1",
  "position": {
   "x": 7.56,
   "y": -13.33,
   "z": -4.49
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.00873,
   "w": 0.99996
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "high_r_1",
  "position": {
   "x": -12.57,
   "y": -14.34,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.9563,
   "w": -0.29237
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "high_r_1",
  "position": {
   "x": -19.41,
   "y": -14.73,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.95882,
   "w": 0.28402
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "main_1",
  "position": {
   "x": -1.02,
   "y": -17.36,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.91355,
   "w": 0.40674
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_roulette_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_roullet",
  "mloHash": "0x63122151",
  "room": "main_1",
  "position": {
   "x": 15.72,
   "y": -17.67,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.92718,
   "w": -0.37461
  },
  "why": "Рулетка набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "mid_r",
  "position": {
   "x": -10.6,
   "y": 19.3,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.94552,
   "w": -0.32557
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "mid_r",
  "position": {
   "x": -4.23,
   "y": 19.05,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.96593,
   "w": 0.25882
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "mid_r",
  "position": {
   "x": -13.21,
   "y": 14.53,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.73135,
   "w": -0.682
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "mid_r",
  "position": {
   "x": -1.84,
   "y": 14.6,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.682,
   "w": 0.73135
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "mid_r",
  "position": {
   "x": -11.14,
   "y": 10.22,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.3665,
   "w": -0.93042
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "mid_r",
  "position": {
   "x": -3.96,
   "y": 10.09,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.33381,
   "w": 0.94264
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "main",
  "position": {
   "x": -15.57,
   "y": -0.51,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.38268,
   "w": 0.92388
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "main",
  "position": {
   "x": 1.13,
   "y": -0.99,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.38268,
   "w": -0.92388
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "high_r",
  "position": {
   "x": 16.28,
   "y": -3.36,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -1,
   "w": 0
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "main",
  "position": {
   "x": -7.52,
   "y": -4.64,
   "z": -4.49
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.99985,
   "w": -0.01745
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "high_r",
  "position": {
   "x": 11.89,
   "y": -5.53,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.93358,
   "w": -0.35837
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "high_r",
  "position": {
   "x": 20.97,
   "y": -6.02,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.88701,
   "w": 0.46175
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "main",
  "position": {
   "x": -11.84,
   "y": -9.04,
   "z": -4.49
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.71934,
   "w": -0.69466
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "main",
  "position": {
   "x": -2.79,
   "y": -9.23,
   "z": -4.49
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.71934,
   "w": 0.69466
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "high_r",
  "position": {
   "x": 20.74,
   "y": -12.41,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.46175,
   "w": 0.88701
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "high_r",
  "position": {
   "x": 11.81,
   "y": -12.67,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.42262,
   "w": -0.90631
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "main",
  "position": {
   "x": -7.52,
   "y": -13.52,
   "z": -4.49
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.00873,
   "w": 0.99996
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "high_r",
  "position": {
   "x": 16.3,
   "y": -14.62,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0,
   "w": 1
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "main",
  "position": {
   "x": 1.07,
   "y": -17.13,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.90631,
   "w": -0.42262
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_black_jack",
  "mloHash": "0x2018e7fe",
  "room": "main",
  "position": {
   "x": -15.53,
   "y": -17.81,
   "z": -4.15
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.93667,
   "w": 0.35021
  },
  "why": "Блэкджек набора на месте по свету пола: точки пятна повторяют кресла модели. Сервер ставит стол скриптом."
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "high1",
  "position": {
   "x": 18.72,
   "y": 28.43,
   "z": -3.65
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.98481,
   "w": 0.17365
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "high1",
  "position": {
   "x": 4.43,
   "y": 21.69,
   "z": -3.65
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.81915,
   "w": -0.57358
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "high1",
  "position": {
   "x": 14.51,
   "y": 17.66,
   "z": -3.6
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0,
   "w": 1
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "low1",
  "position": {
   "x": -28.02,
   "y": 14.8,
   "z": -3.76
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.98481,
   "w": -0.17365
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "high1",
  "position": {
   "x": 25.41,
   "y": 13.81,
   "z": -3.65
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.57358,
   "w": 0.81915
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "low2",
  "position": {
   "x": -7.17,
   "y": 9.22,
   "z": -3.56
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -1,
   "w": 0
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "low3",
  "position": {
   "x": 9.07,
   "y": 2.26,
   "z": -3.6
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.682,
   "w": -0.73135
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "low1",
  "position": {
   "x": -23.31,
   "y": 1.75,
   "z": -3.6
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.99863,
   "w": -0.05234
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "mid1",
  "position": {
   "x": 23.31,
   "y": -4.6,
   "z": -3.67
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.95106,
   "w": 0.30902
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "low2",
  "position": {
   "x": -7.34,
   "y": -4.99,
   "z": -3.56
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0,
   "w": 1
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "low1",
  "position": {
   "x": -28,
   "y": -10.61,
   "z": -3.76
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.17365,
   "w": -0.98481
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "mid1",
  "position": {
   "x": 2.52,
   "y": -11.87,
   "z": -3.67
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.79864,
   "w": -0.60182
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "mid1",
  "position": {
   "x": 15.18,
   "y": -15.83,
   "z": -3.6
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.83867,
   "w": 0.54464
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "mid1",
  "position": {
   "x": 28.29,
   "y": -19.09,
   "z": -3.67
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.64279,
   "w": 0.76604
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "mid1",
  "position": {
   "x": 7.71,
   "y": -26.57,
   "z": -3.67
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.29237,
   "w": -0.9563
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_shell_poker",
  "mloHash": "0xe75cc23a",
  "room": "mid1",
  "position": {
   "x": 20.12,
   "y": -28.05,
   "z": -3.67
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.17365,
   "w": 0.98481
  },
  "why": "Покерный стол набора на месте по свету пола: пятно по форме стола с выступами под кресла. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_vip_shell",
  "mloHash": "0x49e0d441",
  "room": "r7",
  "position": {
   "x": -34.37,
   "y": 16.58,
   "z": -4.245
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70091,
   "w": 0.71325
  },
  "why": "Покерный стол набора в нише r7 левого круглого зала VIP: середина ниши по её стенам (радиус 4,68 м), кресла к центру зала, пол ниши −4,245. Тени VIP (`fr_mj_cas_shadow_vip_left/right/cor_vip`) в наборе не стоят ни в одном помещении, по ним места VIP не снять. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_vip_shell",
  "mloHash": "0x49e0d441",
  "room": "r5",
  "position": {
   "x": -23.5,
   "y": 27.82,
   "z": -4.245
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.00873,
   "w": 0.99996
  },
  "why": "Блэкджек набора в нише r5 левого круглого зала VIP: середина ниши по её стенам (радиус 4,68 м), кресла к центру зала, пол ниши −4,245. Тени VIP (`fr_mj_cas_shadow_vip_left/right/cor_vip`) в наборе не стоят ни в одном помещении, по ним места VIP не снять. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_vip_shell",
  "mloHash": "0x49e0d441",
  "room": "r6",
  "position": {
   "x": -12.42,
   "y": 16.79,
   "z": -4.245
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.69466,
   "w": -0.71934
  },
  "why": "Покерный стол набора в нише r6 левого круглого зала VIP: середина ниши по её стенам (радиус 4,69 м), кресла к центру зала, пол ниши −4,245. Тени VIP (`fr_mj_cas_shadow_vip_left/right/cor_vip`) в наборе не стоят ни в одном помещении, по ним места VIP не снять. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_vip_shell",
  "mloHash": "0x49e0d441",
  "room": "r11",
  "position": {
   "x": 1.17,
   "y": 5.76,
   "z": -4.245
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.88701,
   "w": 0.46175
  },
  "why": "Покерный стол набора в нише r11 среднего круглого зала VIP: середина ниши по её стенам (радиус 4,72 м), кресла к центру зала, пол ниши −4,245. Тени VIP (`fr_mj_cas_shadow_vip_left/right/cor_vip`) в наборе не стоят ни в одном помещении, по ним места VIP не снять. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_vip_shell",
  "mloHash": "0x49e0d441",
  "room": "r10",
  "position": {
   "x": 3.39,
   "y": 21.28,
   "z": -4.245
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.3173,
   "w": 0.94832
  },
  "why": "Блэкджек набора в нише r10 среднего круглого зала VIP: середина ниши по её стенам (радиус 4,68 м), кресла к центру зала, пол ниши −4,245. Тени VIP (`fr_mj_cas_shadow_vip_left/right/cor_vip`) в наборе не стоят ни в одном помещении, по ним места VIP не снять. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_vip_shell",
  "mloHash": "0x49e0d441",
  "room": "r9",
  "position": {
   "x": 19,
   "y": 18.95,
   "z": -4.245
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.43837,
   "w": -0.89879
  },
  "why": "Покерный стол набора в нише r9 среднего круглого зала VIP: середина ниши по её стенам (радиус 4,72 м), кресла к центру зала, пол ниши −4,245. Тени VIP (`fr_mj_cas_shadow_vip_left/right/cor_vip`) в наборе не стоят ни в одном помещении, по ним места VIP не снять. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_vip_shell",
  "mloHash": "0x49e0d441",
  "room": "r15",
  "position": {
   "x": 28.63,
   "y": 18.64,
   "z": -4.245
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.41469,
   "w": 0.90996
  },
  "why": "Покерный стол набора в нише r15 правого круглого зала VIP: середина ниши по её стенам (радиус 4,71 м), кресла к центру зала, пол ниши −4,245. Тени VIP (`fr_mj_cas_shadow_vip_left/right/cor_vip`) в наборе не стоят ни в одном помещении, по ним места VIP не снять. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "fr_mj_cas_black_jack_table",
  "source": "pack",
  "mlo": "fr_mj_cas_vip_shell",
  "mloHash": "0x49e0d441",
  "room": "r13",
  "position": {
   "x": 44.31,
   "y": 20.17,
   "z": -4.245
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.34202,
   "w": -0.93969
  },
  "why": "Блэкджек набора в нише r13 правого круглого зала VIP: середина ниши по её стенам (радиус 4,68 м), кресла к центру зала, пол ниши −4,245. Тени VIP (`fr_mj_cas_shadow_vip_left/right/cor_vip`) в наборе не стоят ни в одном помещении, по ним места VIP не снять. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_poker_h01",
  "source": "pack",
  "mlo": "fr_mj_cas_vip_shell",
  "mloHash": "0x49e0d441",
  "room": "r14",
  "position": {
   "x": 45.64,
   "y": 4.6,
   "z": -4.245
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.89879,
   "w": -0.43837
  },
  "why": "Покерный стол набора в нише r14 правого круглого зала VIP: середина ниши по её стенам (радиус 4,68 м), кресла к центру зала, пол ниши −4,245. Тени VIP (`fr_mj_cas_shadow_vip_left/right/cor_vip`) в наборе не стоят ни в одном помещении, по ним места VIP не снять. Сервер ставит стол скриптом. Место вероятное: подтвердить кадром из игры.",
  "confidence": "probable"
 },
 {
  "archetype": "vw_prop_casino_slot_01a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 21.63,
   "y": 1.54,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.71325,
   "w": -0.70091
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_02a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 21.54,
   "y": 2.5,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.67559,
   "w": -0.73728
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_03a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 21.44,
   "y": 3.6,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.64279,
   "w": -0.76604
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_04a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 21.3,
   "y": 4.67,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.64279,
   "w": -0.76604
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_05a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 13.73,
   "y": 17.72,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.35021,
   "w": -0.93667
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_06a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 12.94,
   "y": 18.37,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.30071,
   "w": -0.95372
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_07a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 12.03,
   "y": 19,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.30071,
   "w": -0.95372
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_08a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 11.18,
   "y": 19.58,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.23345,
   "w": -0.97237
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_01a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 10.27,
   "y": 20.1,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.19081,
   "w": -0.98163
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_02a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 9.4,
   "y": 20.55,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.21644,
   "w": -0.9763
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_03a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 8.39,
   "y": 21.01,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.14781,
   "w": -0.98902
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_04a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 7.45,
   "y": 21.36,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.13053,
   "w": -0.99144
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_05a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -7.46,
   "y": 21.34,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.19937,
   "w": 0.97992
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_06a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -8.39,
   "y": 21,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.23345,
   "w": 0.97237
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_07a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -9.41,
   "y": 20.48,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.26724,
   "w": 0.96363
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_08a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -10.28,
   "y": 20.08,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.25038,
   "w": 0.96815
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_01a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -11.21,
   "y": 19.52,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.26724,
   "w": 0.96363
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_02a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -12.06,
   "y": 18.97,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.30071,
   "w": 0.95372
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_03a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -12.92,
   "y": 18.32,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.35021,
   "w": 0.93667
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_04a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -13.72,
   "y": 17.68,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.34202,
   "w": 0.93969
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_05a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -21.25,
   "y": 4.8,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.62932,
   "w": 0.77715
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_06a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -21.42,
   "y": 3.62,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.68835,
   "w": 0.72537
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_07a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -21.54,
   "y": 2.67,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.67559,
   "w": 0.73728
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_08a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -21.57,
   "y": 1.61,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.71325,
   "w": 0.70091
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_01a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -21.57,
   "y": 0.63,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.69466,
   "w": 0.71934
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_02a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -21.53,
   "y": -0.34,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.73135,
   "w": 0.682
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_03a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -21.4,
   "y": -1.45,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.77715,
   "w": 0.62932
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_04a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -21.28,
   "y": -2.55,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.77162,
   "w": 0.63608
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_05a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -13.7,
   "y": -15.52,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.94264,
   "w": 0.33381
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_06a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -12.95,
   "y": -16.14,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.95372,
   "w": 0.30071
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_07a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -12.03,
   "y": -16.79,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.96126,
   "w": 0.27564
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_08a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -11.16,
   "y": -17.35,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.96815,
   "w": 0.25038
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_01a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -10.28,
   "y": -17.88,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.97437,
   "w": 0.22495
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_02a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -9.35,
   "y": -18.36,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.97992,
   "w": 0.19937
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_03a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -8.39,
   "y": -18.77,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.98163,
   "w": 0.19081
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_04a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -7.42,
   "y": -19.14,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.98481,
   "w": 0.17365
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_05a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 7.46,
   "y": -19.12,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.98163,
   "w": -0.19081
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_06a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 8.37,
   "y": -18.76,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.98325,
   "w": -0.18224
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_07a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 9.42,
   "y": -18.25,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.97237,
   "w": -0.23345
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_08a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 10.32,
   "y": -17.81,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.96363,
   "w": -0.26724
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_01a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 11.23,
   "y": -17.29,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.95882,
   "w": -0.28402
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_02a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 12.08,
   "y": -16.74,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.9563,
   "w": -0.29237
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_03a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 12.94,
   "y": -16.12,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.94552,
   "w": -0.32557
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_04a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 13.78,
   "y": -15.43,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.93358,
   "w": -0.35837
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_05a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 21.28,
   "y": -2.65,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.76041,
   "w": -0.64945
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_06a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 21.44,
   "y": -1.48,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.71934,
   "w": -0.69466
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_07a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 21.54,
   "y": -0.52,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.73728,
   "w": -0.67559
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_08a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 21.6,
   "y": 0.54,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.69466,
   "w": -0.71934
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_01a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -8.76,
   "y": -8.4,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70711,
   "w": 0.70711
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_02a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -9.14,
   "y": -7.49,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.92388,
   "w": 0.38268
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_03a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -10.05,
   "y": -7.11,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -1,
   "w": 0
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_04a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -10.96,
   "y": -7.49,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.92388,
   "w": -0.38268
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_05a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -11.34,
   "y": -8.4,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70711,
   "w": -0.70711
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_06a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -10.96,
   "y": -9.31,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.38268,
   "w": -0.92388
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_07a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -10.05,
   "y": -9.69,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0,
   "w": 1
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_08a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -9.14,
   "y": -9.31,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.38268,
   "w": 0.92388
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_01a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 11.27,
   "y": -8.4,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70711,
   "w": 0.70711
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_02a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 10.89,
   "y": -7.49,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.92388,
   "w": 0.38268
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_03a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 9.98,
   "y": -7.11,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -1,
   "w": 0
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_04a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 9.07,
   "y": -7.49,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.92388,
   "w": -0.38268
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_05a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 8.69,
   "y": -8.4,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70711,
   "w": -0.70711
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_06a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 9.07,
   "y": -9.31,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.38268,
   "w": -0.92388
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_07a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 9.98,
   "y": -9.69,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0,
   "w": 1
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_08a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 10.89,
   "y": -9.31,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.38268,
   "w": 0.92388
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_01a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -8.66,
   "y": 10.3,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70711,
   "w": 0.70711
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_02a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -9.04,
   "y": 11.21,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.92388,
   "w": 0.38268
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_03a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -9.95,
   "y": 11.59,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -1,
   "w": 0
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_04a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -10.86,
   "y": 11.21,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.92388,
   "w": -0.38268
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_05a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -11.24,
   "y": 10.3,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70711,
   "w": -0.70711
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_06a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -10.86,
   "y": 9.39,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.38268,
   "w": -0.92388
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_07a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -9.95,
   "y": 9.01,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0,
   "w": 1
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_08a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": -9.04,
   "y": 9.39,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.38268,
   "w": 0.92388
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_01a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 11.24,
   "y": 10.3,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70711,
   "w": 0.70711
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_02a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 10.86,
   "y": 11.21,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.92388,
   "w": 0.38268
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_03a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 9.95,
   "y": 11.59,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -1,
   "w": 0
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_04a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 9.04,
   "y": 11.21,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.92388,
   "w": -0.38268
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_05a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "lobby_g",
  "position": {
   "x": 8.66,
   "y": 10.3,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.70711,
   "w": -0.70711
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_06a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 9.04,
   "y": 9.39,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.38268,
   "w": -0.92388
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_07a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 9.95,
   "y": 9.01,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": 0,
   "w": 1
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 },
 {
  "archetype": "vw_prop_casino_slot_08a",
  "source": "game",
  "mlo": "fr_mj_cas_shell_gambling_lobby",
  "mloHash": "0x20d72cbc",
  "room": "room2",
  "position": {
   "x": 10.86,
   "y": 9.39,
   "z": -5.84
  },
  "rotation": {
   "x": 0,
   "y": 0,
   "z": -0.38268,
   "w": 0.92388
  },
  "why": "Штатный автомат на месте по свету пола: квадрат под автомат и точка стула перед ним. Тип не подтверждён: восемь штатных по кругу."
 }
];
