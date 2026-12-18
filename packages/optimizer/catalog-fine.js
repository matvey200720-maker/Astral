// Тонкие пункты «Удаления объектов» (13.12.2026): мусор на асфальте по видам и трава по группам.
// Раньше «Мусор на асфальте» ловил 15 записей из 167, а три пункта «Растительности» — две записи
// россыпи. Теперь каждый пункт держит свою группу записей и честно говорит, что убирает.
//
// Мусор — записи `ng_proc_*` таблицы `procObjInfos`: имя модели однозначно говорит, что это.
// Шприц (`ng_proc_syrnige*`) и мусор морского дна (`prop_rub_flotsam_*`, теги `SEABED_TRASH_*`)
// не входят ни в один пункт: шприц игровой, а дно — отдельная «Мелочь на пляжах».
// Трава — записи таблицы `plantInfos`: группа определяется тегом и флагами записи (`plants.js`).

const text = (ru, uk, en, de, pl, fr) => ({ ru, uk, en, de, pl, fr });

const tweak = (id, groupId, load, risk, title, summary, detail, recipe) => ({
  id,
  group: groupId,
  load,
  risk,
  title,
  summary,
  detail,
  recipe,
});

/* Имя модели начинается с одного из образцов (регистр уже приведён к нижнему). */
const startsWithAny = (prefixes) => (model) => {
  if (!model) return false;
  const name = `${model}`;
  return prefixes.some((prefix) => name.startsWith(prefix));
};

/**
 * Виды мусора на асфальте: пункт → начала имён моделей. Один вид — одна запись
 * в одном пункте; тест сверяет это по таблице живой сборки игры.
 */
export const STREET_LITTER_KINDS = Object.freeze({
  "street-litter-paper": Object.freeze([
    "ng_proc_paper",
    "ng_proc_food_",
    "ng_proc_pizza",
    "ng_proc_binbag",
  ]),
  "street-litter-bottles": Object.freeze([
    "ng_proc_litter_plasbot",
    "ng_proc_brkbottle",
    "ng_proc_beerbottle",
    "ng_proc_sodacan",
    "ng_proc_sodacup",
    "ng_proc_coffee",
    "ng_proc_spraycan",
    "ng_proc_paintcan",
  ]),
  "street-litter-cigs": Object.freeze(["ng_proc_cigbuts", "ng_proc_cigpak"]),
  "street-fallen-leaves": Object.freeze(["ng_proc_leaves"]),
  "street-litter-rubble": Object.freeze([
    "ng_proc_brick",
    "ng_proc_block",
    "ng_proc_wood",
    "ng_proc_tyre",
    "ng_proc_rebar",
    "ng_proc_concchips",
  ]),
});

const litter = (id) => ({
  kind: "procedural",
  match: startsWithAny(STREET_LITTER_KINDS[id]),
  action: { remove: true },
});

export const STREET_LITTER_TWEAKS = Object.freeze([
  tweak(
    "street-litter-paper",
    "streets",
    1,
    "look",
    text(
      "Бумага и обёртки",
      "Папір і обгортки",
      "Paper and wrappers",
      "Papier und Verpackungen",
      "Papier i opakowania",
      "Papier et emballages",
    ),
    text(
      "Газеты, бумага, обёртки от еды и мусорные пакеты не валяются на тротуарах",
      "Газети, папір, обгортки від їжі й сміттєві пакети не валяються на тротуарах",
      "Newspapers, paper, food wrappers and bin bags stop lying on the pavement",
      "Zeitungen, Papier, Essensverpackungen und Müllsäcke liegen nicht mehr auf den Gehwegen",
      "Gazety, papier, opakowania po jedzeniu i worki na śmieci nie leżą już na chodnikach",
      "Journaux, papiers, emballages de nourriture et sacs-poubelle ne jonchent plus les trottoirs",
    ),
    text(
      "Из таблицы россыпи убираются записи бумаги, газет, журналов, обёрток еды, коробок из-под пиццы и мусорных пакетов. Урны и мешки, расставленные на картах вручную, остаются на местах.",
      "З таблиці розсипу прибираються записи паперу, газет, журналів, обгорток їжі, коробок із-під піци й сміттєвих пакетів. Урни й мішки, розставлені на картах вручну, лишаються на місцях.",
      "Entries for paper, newspapers, magazines, food wrappers, pizza boxes and bin bags are dropped from the scatter table. Bins and bags placed by hand on the maps stay where they are.",
      "Die Einträge für Papier, Zeitungen, Zeitschriften, Essensverpackungen, Pizzakartons und Müllsäcke werden aus der Streutabelle entfernt. Von Hand auf den Karten platzierte Tonnen und Säcke bleiben an ihrem Platz.",
      "Wpisy papieru, gazet, czasopism, opakowań po jedzeniu, pudełek po pizzy i worków na śmieci są usuwane z tabeli rozsypu. Kosze i worki ustawione ręcznie na mapach zostają na miejscu.",
      "Les entrées du papier, des journaux, des magazines, des emballages de nourriture, des boîtes de pizza et des sacs-poubelle sont retirées de la table de dispersion. Les poubelles et sacs placés à la main sur les cartes restent en place.",
    ),
    litter("street-litter-paper"),
  ),
  tweak(
    "street-litter-bottles",
    "streets",
    1,
    "look",
    text(
      "Бутылки и банки",
      "Пляшки та банки",
      "Bottles and cans",
      "Flaschen und Dosen",
      "Butelki i puszki",
      "Bouteilles et canettes",
    ),
    text(
      "Бутылки, банки, стаканчики и баллончики больше не валяются под ногами",
      "Пляшки, банки, стаканчики й балончики більше не валяються під ногами",
      "Bottles, cans, cups and spray cans stop lying around underfoot",
      "Flaschen, Dosen, Becher und Sprühdosen liegen nicht mehr herum",
      "Butelki, puszki, kubki i spraye nie walają się już pod nogami",
      "Les bouteilles, canettes, gobelets et bombes de peinture ne traînent plus sous les pieds",
    ),
    text(
      "Из таблицы россыпи убираются записи пластиковых и стеклянных бутылок, банок, стаканчиков из-под напитков и кофе, баллончиков и банок из-под краски. Урны и контейнеры, расставленные вручную, остаются на местах.",
      "З таблиці розсипу прибираються записи пластикових і скляних пляшок, банок, стаканчиків з-під напоїв і кави, балончиків та банок із-під фарби. Урни й контейнери, розставлені вручну, лишаються на місцях.",
      "Entries for plastic and glass bottles, cans, drink and coffee cups, spray cans and paint cans are dropped from the scatter table. Hand-placed bins and containers stay where they are.",
      "Die Einträge für Plastik- und Glasflaschen, Dosen, Getränke- und Kaffeebecher, Sprühdosen und Farbdosen werden aus der Streutabelle entfernt. Von Hand platzierte Tonnen und Container bleiben an ihrem Platz.",
      "Wpisy plastikowych i szklanych butelek, puszek, kubków po napojach i kawie, sprayów oraz puszek po farbie są usuwane z tabeli rozsypu. Kosze i kontenery ustawione ręcznie zostają na miejscu.",
      "Les entrées des bouteilles en plastique et en verre, canettes, gobelets de boissons et de café, bombes aérosol et pots de peinture sont retirées de la table de dispersion. Les poubelles et conteneurs placés à la main restent en place.",
    ),
    litter("street-litter-bottles"),
  ),
  tweak(
    "street-litter-cigs",
    "streets",
    1,
    "look",
    text(
      "Окурки и пачки",
      "Недопалки й пачки",
      "Cigarette butts and packs",
      "Zigarettenstummel und Schachteln",
      "Niedopałki i paczki",
      "Mégots et paquets",
    ),
    text(
      "Окурки и пустые пачки сигарет не усеивают тротуары",
      "Недопалки й порожні пачки цигарок не всіюють тротуари",
      "Cigarette butts and empty packs stop dotting the pavement",
      "Zigarettenstummel und leere Schachteln liegen nicht mehr auf den Gehwegen",
      "Niedopałki i puste paczki po papierosach nie zaśmiecają już chodników",
      "Les mégots et paquets de cigarettes vides ne parsèment plus les trottoirs",
    ),
    text(
      "Из таблицы россыпи убираются записи окурков и пустых пачек из-под сигарет. Остальной мусор на тротуарах остаётся: у него свои пункты.",
      "З таблиці розсипу прибираються записи недопалків і порожніх пачок із-під цигарок. Решта сміття на тротуарах лишається: у нього свої пункти.",
      "Entries for cigarette butts and empty cigarette packs are dropped from the scatter table. The rest of the litter on the pavement stays; it has its own switches.",
      "Die Einträge für Zigarettenstummel und leere Zigarettenschachteln werden aus der Streutabelle entfernt. Der übrige Müll auf den Gehwegen bleibt: Er hat eigene Schalter.",
      "Wpisy niedopałków i pustych paczek po papierosach są usuwane z tabeli rozsypu. Pozostałe śmieci na chodnikach zostają: mają własne przełączniki.",
      "Les entrées des mégots et des paquets de cigarettes vides sont retirées de la table de dispersion. Les autres détritus sur les trottoirs restent\u00a0: ils ont leurs propres réglages.",
    ),
    litter("street-litter-cigs"),
  ),
  tweak(
    "street-fallen-leaves",
    "streets",
    2,
    "look",
    text(
      "Опавшие листья",
      "Опале листя",
      "Fallen leaves",
      "Heruntergefallenes Laub",
      "Opadłe liście",
      "Feuilles mortes",
    ),
    text(
      "Листья не устилают тротуары, обочины и дворы",
      "Листя не встеляє тротуари, узбіччя й подвір'я",
      "Leaves stop carpeting pavements, verges and yards",
      "Laub liegt nicht mehr auf Gehwegen, Seitenstreifen und Höfen",
      "Liście nie zaściełają już chodników, poboczy i podwórek",
      "Les feuilles ne recouvrent plus trottoirs, bas-côtés et cours",
    ),
    text(
      "Из таблицы россыпи убираются записи опавших листьев: листьев в таблице больше, чем любого другого мусора. Деревья и трава не затрагиваются.",
      "З таблиці розсипу прибираються записи опалого листя: листя в таблиці більше, ніж будь-якого іншого сміття. Дерева й трава не зачіпаються.",
      "Entries for fallen leaves are dropped from the scatter table; there are more leaf entries than any other kind of litter. Trees and grass are not touched.",
      "Die Einträge für Laub werden aus der Streutabelle entfernt; Laub hat mehr Einträge als jede andere Müllart. Bäume und Gras bleiben unberührt.",
      "Wpisy opadłych liści są usuwane z tabeli rozsypu; liści jest w niej więcej niż jakichkolwiek innych śmieci. Drzewa i trawa nie są zmieniane.",
      "Les entrées des feuilles mortes sont retirées de la table de dispersion\u00a0; il y en a plus que pour tout autre type de détritus. Les arbres et l’herbe ne sont pas touchés.",
    ),
    litter("street-fallen-leaves"),
  ),
  tweak(
    "street-litter-rubble",
    "streets",
    1,
    "look",
    text(
      "Кирпичи, блоки и шины",
      "Цегла, блоки й шини",
      "Bricks, blocks and tyres",
      "Ziegel, Blöcke und Reifen",
      "Cegły, bloki i opony",
      "Briques, parpaings et pneus",
    ),
    text(
      "Строительный мусор не валяется на улицах: кирпичи, блоки, доски, арматура и шины",
      "Будівельне сміття не валяється на вулицях: цегла, блоки, дошки, арматура й шини",
      "Building debris stops lying in the streets: bricks, blocks, planks, rebar and tyres",
      "Bauschutt liegt nicht mehr auf den Straßen: Ziegel, Blöcke, Bretter, Bewehrungsstahl und Reifen",
      "Gruz budowlany nie leży już na ulicach: cegły, bloki, deski, pręty zbrojeniowe i opony",
      "Les gravats ne traînent plus dans les rues\u00a0: briques, parpaings, planches, fers à béton et pneus",
    ),
    text(
      "Из таблицы россыпи убираются записи кирпичей, бетонных блоков и крошки, досок, арматуры и старых шин. Стройплощадки и свалки, расставленные на картах вручную, остаются как есть.",
      "З таблиці розсипу прибираються записи цегли, бетонних блоків і крихти, дощок, арматури й старих шин. Будмайданчики та звалища, розставлені на картах вручну, лишаються як є.",
      "Entries for bricks, concrete blocks and chips, planks, rebar and old tyres are dropped from the scatter table. Building sites and dumps placed by hand on the maps stay as they are.",
      "Die Einträge für Ziegel, Betonblöcke und -brocken, Bretter, Bewehrungsstahl und Altreifen werden aus der Streutabelle entfernt. Von Hand auf den Karten platzierte Baustellen und Müllhalden bleiben, wie sie sind.",
      "Wpisy cegieł, betonowych bloków i odłamków, desek, prętów zbrojeniowych i starych opon są usuwane z tabeli rozsypu. Place budowy i wysypiska ustawione ręcznie na mapach zostają bez zmian.",
      "Les entrées des briques, parpaings et éclats de béton, planches, fers à béton et vieux pneus sont retirées de la table de dispersion. Les chantiers et décharges placés à la main sur les cartes restent tels quels.",
    ),
    litter("street-litter-rubble"),
  ),
]);

/* ---------------------------------------------------------------- трава по группам */

/* Трава и кусты — укрытие: у плитки такого пункта значок «!» с подсказкой о блокировке (`part-risk.js`). */

/* Множитель плотности: «реже» — вдвое, «убрать» — ноль. */
const plants = (group, density) => ({
  kind: "plants",
  group,
  action: { density },
});

export const PLANT_THIN_FACTOR = 0.5;

export const PLANT_TWEAKS = Object.freeze([
  tweak(
    "grass-city-thin",
    "vegetation",
    3,
    "look",
    text(
      "Городская трава реже",
      "Міська трава рідше",
      "Thinner city grass",
      "Weniger Stadtgras",
      "Rzadsza trawa w mieście",
      "Herbe urbaine plus clairsemée",
    ),
    text(
      "Трава на городских газонах, обочинах и пустырях растёт вдвое реже",
      "Трава на міських газонах, узбіччях і пустирях росте вдвічі рідше",
      "Grass on city lawns, verges and wasteland grows half as dense",
      "Gras auf Stadtrasen, Seitenstreifen und Brachflächen wächst nur halb so dicht",
      "Trawa na miejskich trawnikach, poboczach i nieużytkach rośnie o połowę rzadziej",
      "L’herbe des pelouses, bas-côtés et terrains vagues de la ville pousse deux fois moins dense",
    ),
    text(
      "В таблице растений плотность городской травы уменьшается вдвое. Газоны остаются зелёными, но становятся реже; на город приходится около половины всей плотности травы в таблице игры.",
      "У таблиці рослин щільність міської трави зменшується вдвічі. Газони лишаються зеленими, але стають рідшими; на місто припадає близько половини всієї щільності трави в таблиці гри.",
      "The plant table halves the density of city grass. Lawns stay green but get sparser; the city accounts for about half of all grass density in the game table.",
      "In der Pflanzentabelle wird die Dichte des Stadtgrases halbiert. Rasen bleibt grün, wird aber lichter; auf die Stadt entfällt etwa die Hälfte der gesamten Grasdichte der Spieltabelle.",
      "W tabeli roślin gęstość miejskiej trawy zmniejsza się o połowę. Trawniki zostają zielone, ale stają się rzadsze; na miasto przypada około połowy całej gęstości trawy w tabeli gry.",
      "La table des plantes réduit de moitié la densité de l’herbe urbaine. Les pelouses restent vertes mais deviennent plus clairsemées\u00a0; la ville représente environ la moitié de toute la densité d’herbe de la table du jeu.",
    ),
    plants("city", PLANT_THIN_FACTOR),
  ),
  tweak(
    "grass-city-remove",
    "vegetation",
    6,
    "look",
    text(
      "Городскую траву убрать",
      "Міську траву прибрати",
      "Remove city grass",
      "Stadtgras entfernen",
      "Usuń trawę w mieście",
      "Supprimer l’herbe urbaine",
    ),
    text(
      "Трава в городе исчезает совсем: газоны и пустыри становятся голой землёй",
      "Трава в місті зникає зовсім: газони й пустирі стають голою землею",
      "City grass disappears entirely: lawns and wasteland turn to bare ground",
      "Stadtgras verschwindet ganz: Rasen und Brachflächen werden zu kahlem Boden",
      "Trawa w mieście znika całkowicie: trawniki i nieużytki stają się gołą ziemią",
      "L’herbe urbaine disparaît complètement\u00a0: pelouses et terrains vagues deviennent de la terre nue",
    ),
    text(
      "Плотность городской травы в таблице растений обнуляется. Газоны, обочины и пустыри остаются без травы, видна земля под ней. Трава за городом не затрагивается.",
      "Щільність міської трави в таблиці рослин обнуляється. Газони, узбіччя й пустирі лишаються без трави, видно землю під нею. Трава за містом не зачіпається.",
      "The density of city grass in the plant table is set to zero. Lawns, verges and wasteland are left without grass and the ground shows through. Grass outside the city is not touched.",
      "Die Dichte des Stadtgrases in der Pflanzentabelle wird auf null gesetzt. Rasen, Seitenstreifen und Brachflächen bleiben ohne Gras, der Boden darunter ist sichtbar. Gras außerhalb der Stadt bleibt unberührt.",
      "Gęstość miejskiej trawy w tabeli roślin zostaje wyzerowana. Trawniki, pobocza i nieużytki zostają bez trawy, widać ziemię pod nią. Trawa poza miastem nie jest zmieniana.",
      "La densité de l’herbe urbaine dans la table des plantes est mise à zéro. Pelouses, bas-côtés et terrains vagues restent sans herbe, la terre est visible. L’herbe hors de la ville n’est pas touchée.",
    ),
    plants("city", 0),
  ),
  tweak(
    "grass-wild-thin",
    "vegetation",
    3,
    "look",
    text(
      "Трава за городом реже",
      "Трава за містом рідше",
      "Thinner grass outside the city",
      "Weniger Gras außerhalb der Stadt",
      "Rzadsza trawa poza miastem",
      "Herbe plus clairsemée hors de la ville",
    ),
    text(
      "Луга, лес, пустыня и берега зарастают вдвое реже",
      "Луки, ліс, пустеля й береги заростають вдвічі рідше",
      "Meadows, forest, desert and shores grow half as dense",
      "Wiesen, Wald, Wüste und Ufer wachsen nur halb so dicht zu",
      "Łąki, las, pustynia i brzegi zarastają o połowę rzadziej",
      "Prairies, forêt, désert et rivages sont deux fois moins fournis",
    ),
    text(
      "Плотность травы и мелких растений на лугах, в лесу, в пустыне и по берегам уменьшается вдвое. Кусты на склонах, городская трава и водоросли — отдельные пункты.",
      "Щільність трави й дрібних рослин на луках, у лісі, в пустелі та по берегах зменшується вдвічі. Кущі на схилах, міська трава й водорості — окремі пункти.",
      "The density of grass and small plants in meadows, forest, desert and along shores is halved. Slope bushes, city grass and seaweed are separate switches.",
      "Die Dichte von Gras und kleinen Pflanzen auf Wiesen, im Wald, in der Wüste und an Ufern wird halbiert. Büsche an Hängen, Stadtgras und Algen sind eigene Schalter.",
      "Gęstość trawy i drobnych roślin na łąkach, w lesie, na pustyni i nad brzegami zmniejsza się o połowę. Krzewy na zboczach, trawa w mieście i wodorosty to osobne przełączniki.",
      "La densité de l’herbe et des petites plantes dans les prairies, la forêt, le désert et sur les rives est réduite de moitié. Les buissons des pentes, l’herbe urbaine et les algues sont des réglages distincts.",
    ),
    plants("wild", PLANT_THIN_FACTOR),
  ),
  tweak(
    "bushes-slopes-thin",
    "vegetation",
    2,
    "look",
    text(
      "Кусты на склонах реже",
      "Кущі на схилах рідше",
      "Fewer bushes on slopes",
      "Weniger Büsche an Hängen",
      "Mniej krzewów na zboczach",
      "Moins de buissons sur les pentes",
    ),
    text(
      "Кусты и подлесок на горных и холмистых склонах растут вдвое реже",
      "Кущі й підлісок на гірських і горбистих схилах ростуть вдвічі рідше",
      "Bushes and undergrowth on mountain and hill slopes grow half as dense",
      "Büsche und Unterholz an Berg- und Hügelhängen wachsen nur halb so dicht",
      "Krzewy i podszycie na górskich i pagórkowatych zboczach rosną o połowę rzadziej",
      "Buissons et sous-bois sur les pentes des montagnes et collines sont deux fois moins denses",
    ),
    text(
      "Плотность кустов и мелких растений на горных и холмистых склонах уменьшается вдвое. Деревья — отдельные модели на картах, правка их не трогает.",
      "Щільність кущів і дрібних рослин на гірських і горбистих схилах зменшується вдвічі. Дерева — окремі моделі на картах, правка їх не зачіпає.",
      "The density of bushes and small plants on mountain and hill slopes is halved. Trees are separate models on the maps and this change does not touch them.",
      "Die Dichte von Büschen und kleinen Pflanzen an Berg- und Hügelhängen wird halbiert. Bäume sind eigene Modelle auf den Karten und bleiben von dieser Änderung unberührt.",
      "Gęstość krzewów i drobnych roślin na górskich i pagórkowatych zboczach zmniejsza się o połowę. Drzewa to osobne modele na mapach i ta zmiana ich nie dotyka.",
      "La densité des buissons et des petites plantes sur les pentes des montagnes et des collines est réduite de moitié. Les arbres sont des modèles distincts sur les cartes et ce réglage n’y touche pas.",
    ),
    plants("slopes", PLANT_THIN_FACTOR),
  ),
  tweak(
    "seaweed-remove",
    "vegetation",
    1,
    "look",
    text(
      "Водоросли на дне убрать",
      "Водорості на дні прибрати",
      "Remove seabed weeds",
      "Algen am Meeresboden entfernen",
      "Usuń wodorosty z dna",
      "Supprimer les algues du fond",
    ),
    text(
      "Водоросли и кораллы на морском дне исчезают",
      "Водорості й корали на морському дні зникають",
      "Weeds and corals on the sea floor disappear",
      "Algen und Korallen am Meeresboden verschwinden",
      "Wodorosty i korale na dnie morza znikają",
      "Les algues et coraux du fond marin disparaissent",
    ),
    text(
      "Плотность подводных записей таблицы растений (водоросли, ламинария, кораллы) обнуляется. Дно остаётся песком и камнями. Над водой ничего не меняется.",
      "Щільність підводних записів таблиці рослин (водорості, ламінарія, корали) обнуляється. Дно лишається піском і камінням. Над водою нічого не змінюється.",
      "The density of the underwater entries in the plant table (seaweed, kelp, corals) is set to zero. The floor stays sand and stones. Nothing changes above water.",
      "Die Dichte der Unterwassereinträge der Pflanzentabelle (Algen, Seetang, Korallen) wird auf null gesetzt. Der Grund bleibt Sand und Steine. Über Wasser ändert sich nichts.",
      "Gęstość podwodnych wpisów tabeli roślin (wodorosty, listownice, korale) zostaje wyzerowana. Dno zostaje piaskiem i kamieniami. Nad wodą nic się nie zmienia.",
      "La densité des entrées sous-marines de la table des plantes (algues, laminaires, coraux) est mise à zéro. Le fond reste fait de sable et de pierres. Rien ne change au-dessus de l’eau.",
    ),
    plants("seabed", 0),
  ),
]);

/**
 * Прежние пункты, которых в каталоге больше нет: id → чем их заменяет профиль.
 * Человек, у которого был включён «Мусор на асфальте», получает все пять видов
 * мусора, а «Кусты и трава реже» — три «реже»; «Зелень рисуется ближе» правила
 * две записи россыпи, и замены у неё нет.
 */
export const OPTIMIZER_LEGACY_TWEAKS = Object.freeze({
  "street-litter": Object.freeze(Object.keys(STREET_LITTER_KINDS)),
  "vegetation-thinning": Object.freeze([
    "grass-city-thin",
    "grass-wild-thin",
    "bushes-slopes-thin",
  ]),
  "vegetation-remove-small": Object.freeze([
    "grass-city-thin",
    "grass-wild-thin",
    "bushes-slopes-thin",
  ]),
  "vegetation-distance": Object.freeze([]),
});

/**
 * Что прежний пункт оставил в файле, когда профиль читают как «уже стоящий» (для возврата).
 * Прежние «Растительность»-пункты правили записи россыпи (`procObjInfos`), таблицу растений
 * они не трогали, и делить её на новые множители при возврате нельзя: вместо них берётся
 * правка россыпи из нынешнего каталога, у которой возврат — штатная таблица, а не деление.
 */
export const OPTIMIZER_LEGACY_INSTALLED = Object.freeze({
  ...OPTIMIZER_LEGACY_TWEAKS,
  "vegetation-thinning": Object.freeze(["street-debris-thinning"]),
  "vegetation-remove-small": Object.freeze(["street-debris-thinning"]),
  "vegetation-distance": Object.freeze(["street-debris-thinning"]),
});
