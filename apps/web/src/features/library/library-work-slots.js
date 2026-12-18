/*
 * Работы мастерской, у которых нет своей плитки на полке мастерской, но которые пишут в игру и обязаны стоять в «Библиотеке» (09.12.2026).
 *
 * «Библиотека» собирается по слотам: запись установки (`workshop-library.js: RECORD_KEYS`) называет слот, а слот должен быть среди плиток полки. У восьми работ слота на полке нет:
 *  - «Деревья» — гирлянды и листопад с 06.12 внутри «Растительности», отдельной плитки нет, а запись и точка отката остались;
 *  - «Интерьеры серверов» — на полке мастерской три плитки проектов, а в игре стоит один мод слоя на все проекты разом;
 *  - «Значки карты» — отдельная точка отката рядом с точкой самой карты;
 *  - «Метки и GPS» — плитку убрали с полки 11.10.2026 (метка и маршрут — инструменты мини-карты), запись осталась;
 *  - «Интерьеры проектов», «Интерьеры магазинов», «Интерьеры Majestic RP» — редакторы спрятаны владельцем, а в игре они могли остаться от прежних версий.
 *  - «Полоска HP» — редактор спрятан и закрыт владельцем 09.12.2026 (на серверах полосу рисует сервер), а поставленная раньше полоска в игре осталась: строка — чтобы её снять.
 * Раньше запись у них была, а строки в «Библиотеке» не было, и убрать их оттуда было нечем (владелец, 09.12.2026). Сверка — `test/library-works.test.jsx`: у каждого слота реестра записей есть строка.
 *
 * Эти слоты живут здесь, а не в таксономии каталога: в мастерской они плиток не получают (`libraryRootSlots` подмешивает их только на полку библиотеки). Карандаш («Доделать в редакторе»)
 * открывает редактор по тому же слоту (`useWorkshopEditors.jsx: resolveEditor`): деревья — «Растительность», иконки — большая карта, интерьеры серверов — полка первого готового проекта.
 */

import { isWorkshopEditorHidden } from "../workshop/hidden-editors.js";

export const LIBRARY_WORK_SLOTS = Object.freeze([
  Object.freeze({
    id: "trees",
    title: {
      ru: "Деревья",
      uk: "Дерева",
      en: "Trees",
      de: "Bäume",
      pl: "Drzewa",
      fr: "Arbres",
    },
    description: {
      ru: "Гирлянды и листопад",
      uk: "Гірлянди й листопад",
      en: "Garlands and falling leaves",
      de: "Lichterketten und Laubfall",
      pl: "Girlandy i opadanie liści",
      fr: "Guirlandes et chute de feuilles",
    },
  }),
  Object.freeze({
    id: "server-interiors",
    title: {
      ru: "Интерьеры серверов",
      uk: "Інтер’єри серверів",
      en: "Server interiors",
      de: "Server-Innenräume",
      pl: "Wnętrza serwerów",
      fr: "Intérieurs de serveurs",
    },
    description: {
      ru: "Помещения серверов, что стоят в игре",
      uk: "Приміщення серверів, що стоять у грі",
      en: "Server interiors that stand in the game",
      de: "Serverräume, die im Spiel stehen",
      pl: "Wnętrza serwerów, które stoją w grze",
      fr: "Intérieurs de serveurs installés dans le jeu",
    },
  }),
  Object.freeze({
    id: "blip-icons",
    title: {
      ru: "Значки карты",
      uk: "Значки мапи",
      en: "Map icons",
      de: "Kartensymbole",
      pl: "Ikony mapy",
      fr: "Icônes de la carte",
    },
    description: {
      ru: "Значки на карте игры: заменены, скрыты, свои",
      uk: "Значки на мапі гри: замінені, сховані, власні",
      en: "Game map icons: replaced, hidden, custom",
      de: "Symbole der Spielkarte: ersetzt, ausgeblendet, eigene",
      pl: "Ikony na mapie gry: zmienione, ukryte, własne",
      fr: "Icônes de la carte du jeu\u00a0: remplacées, masquées, personnalisées",
    },
  }),
  Object.freeze({
    id: "blips",
    title: {
      ru: "Метки и GPS",
      uk: "Мітки й GPS",
      en: "Markers and GPS",
      de: "Markierungen und GPS",
      pl: "Znaczniki i GPS",
      fr: "Repères et GPS",
    },
    description: {
      ru: "Цвет и значок метки, маршрут сервера",
      uk: "Колір і значок мітки, маршрут сервера",
      en: "Marker colour and icon, server route",
      de: "Farbe und Symbol der Markierung, Serverroute",
      pl: "Kolor i ikona znacznika, trasa serwera",
      fr: "Couleur et icône du repère, itinéraire du serveur",
    },
  }),
  Object.freeze({
    id: "projectinteriors",
    title: {
      ru: "Интерьеры проектов",
      uk: "Інтер’єри проєктів",
      en: "Project interiors",
      de: "Projekt-Innenräume",
      pl: "Wnętrza projektów",
      fr: "Intérieurs de projets",
    },
    description: {
      ru: "Помещения проектов, что стоят в игре",
      uk: "Приміщення проєктів, що стоять у грі",
      en: "Project interiors that stand in the game",
      de: "Projekträume, die im Spiel stehen",
      pl: "Wnętrza projektów, które stoją w grze",
      fr: "Intérieurs de projets installés dans le jeu",
    },
  }),
  Object.freeze({
    id: "shops",
    title: {
      ru: "Интерьеры магазинов",
      uk: "Інтер’єри магазинів",
      en: "Shop interiors",
      de: "Geschäfts-Innenräume",
      pl: "Wnętrza sklepów",
      fr: "Intérieurs de magasins",
    },
    description: {
      ru: "Магазины и заправки, что стоят в игре",
      uk: "Магазини й заправки, що стоять у грі",
      en: "Shops and gas stations that stand in the game",
      de: "Geschäfte und Tankstellen, die im Spiel stehen",
      pl: "Sklepy i stacje paliw, które stoją w grze",
      fr: "Magasins et stations-service installés dans le jeu",
    },
  }),
  Object.freeze({
    id: "majestic-interiors",
    title: {
      ru: "Интерьеры Majestic RP",
      uk: "Інтер’єри Majestic RP",
      en: "Majestic RP interiors",
      de: "Majestic-RP-Innenräume",
      pl: "Wnętrza Majestic RP",
      fr: "Intérieurs de Majestic RP",
    },
    description: {
      ru: "Помещения Majestic RP, что стоят в игре",
      uk: "Приміщення Majestic RP, що стоять у грі",
      en: "Majestic RP interiors that stand in the game",
      de: "Majestic-RP-Räume, die im Spiel stehen",
      pl: "Wnętrza Majestic RP, które stoją w grze",
      fr: "Intérieurs de Majestic RP installés dans le jeu",
    },
  }),
  Object.freeze({
    id: "target-hp",
    title: {
      ru: "Полоска HP",
      uk: "Смужка HP",
      en: "HP bar",
      de: "HP-Leiste",
      pl: "Pasek HP",
      fr: "Barre de HP",
    },
    description: {
      ru: "Полоска здоровья и брони над игроком, что стоит в игре",
      uk: "Смужка здоров’я та броні над гравцем, що стоїть у грі",
      en: "Health and armour bar above players that stands in the game",
      de: "Gesundheits- und Panzerungsleiste über Spielern, die im Spiel steht",
      pl: "Pasek zdrowia i pancerza nad graczem, który stoi w grze",
      fr: "Barre de santé et d’armure au-dessus des joueurs installée dans le jeu",
    },
  }),
]);

export const LIBRARY_WORK_SLOT_IDS = Object.freeze(
  LIBRARY_WORK_SLOTS.map((slot) => slot.id),
);

/* Скрытые владельцем редакторы (`hidden-editors.js`): работа в игре может стоять с прежних версий, строка в «Библиотеке» нужна, чтобы её снять, а карандаш («Доделать в редакторе») не открывает спрятанное. */
export const LIBRARY_NO_EDITOR_SLOT_IDS = Object.freeze([
  "projectinteriors",
  "shops",
  "majestic-interiors",
  "target-hp",
]);

/* У строки «Библиотеки» нет кнопки редактора: редактор спрятан. «Интерьеры магазинов» на канале alpha открыты (`hidden-editors.js`) — у них кнопка есть. */
export const libraryRowHasNoEditor = (slotId) =>
  LIBRARY_NO_EDITOR_SLOT_IDS.includes(slotId) &&
  !(slotId === "shops" && !isWorkshopEditorHidden("shops"));
