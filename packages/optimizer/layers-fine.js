// Слои «Удаления объектов», разрезанные 13.12.2026 по тем же файлам, что и прежние цельные
// «lawn-grass», «litter-large» и «shelf-goods»: магазины — по одному, газоны — по местности,
// мусор — урны и мешки. Тексты на шести языках; прирост кадров у магазинов — внутри них, а не
// на улице, и это сказано в каждом описании.

const text = (ru, uk, en, de, pl, fr) => ({ ru, uk, en, de, pl, fr });
const LANGUAGES = ["ru", "uk", "en", "de", "pl", "fr"];
const join = (...parts) =>
  Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      parts.map((part) => part[language]).join(" "),
    ]),
  );

const SHOP_NOTE = text(
  "Прирост — в магазинах, а не на улице: снаружи кадр не меняется.",
  "Приріст — у магазинах, а не на вулиці: надворі кадр не змінюється.",
  "The gain is inside the shops, not on the street: outside, the frame is unchanged.",
  "Der Gewinn liegt in den Läden, nicht auf der Straße: draußen bleibt das Bild unverändert.",
  "Zysk jest w sklepach, a nie na ulicy: na zewnątrz obraz się nie zmienia.",
  "Le gain se trouve dans les magasins, pas dans la rue\u00a0: à l’extérieur, l’image ne change pas.",
);
const FROM_AFAR = text(
  "Издали такие магазины рисуются упрощённо.",
  "Здалеку такі магазини малюються спрощено.",
  "From afar these shops are drawn simplified.",
  "Aus der Ferne werden diese Läden vereinfacht gezeichnet.",
  "Z daleka takie sklepy są rysowane w uproszczeniu.",
  "De loin, ces magasins sont dessinés de façon simplifiée.",
);
const DUMPSTERS = text(
  "Большие мусорные контейнеры остаются: за ними прячутся, и с ними работают скрипты серверов.",
  "Великі сміттєві контейнери лишаються: за ними ховаються, і з ними працюють скрипти серверів.",
  "Large dumpsters stay: people take cover behind them and server scripts use them.",
  "Große Müllcontainer bleiben: Man geht dahinter in Deckung und Server-Skripte nutzen sie.",
  "Duże kontenery na śmieci zostają: chowa się za nimi i używają ich skrypty serwerów.",
  "Les grands conteneurs restent\u00a0: on s’y met à couvert et les scripts des serveurs s’en servent.",
);
const LAWN_GREEN = text(
  "Газон остаётся зелёным — исчезают только травинки над ним.",
  "Газон лишається зеленим — зникають лише травинки над ним.",
  "Lawns stay green — only the blades above them go.",
  "Der Rasen bleibt grün – nur die Halme darüber verschwinden.",
  "Trawnik zostaje zielony — znikają tylko źdźbła nad nim.",
  "La pelouse reste verte — seuls les brins au-dessus disparaissent.",
);

const shop = (id, summary, detail, withDistance = false) => ({
  id,
  icon: "store",
  fps: "some",
  source: "files",
  summary,
  detail: join(detail, ...(withDistance ? [FROM_AFAR] : []), SHOP_NOTE),
});

export const FINE_LAYERS = Object.freeze([
  {
    id: "lawn-city",
    icon: "tree",
    fps: "more",
    source: "files",
    summary: text(
      "Густая трава газонов и сорняки у тротуаров в городе",
      "Густа трава газонів і бур'яни біля тротуарів у місті",
      "Dense lawn grass and weeds by pavements in the city",
      "Dichtes Rasengras und Unkraut an Gehwegen in der Stadt",
      "Gęsta trawa trawników i chwasty przy chodnikach w mieście",
      "Herbe dense des pelouses et mauvaises herbes le long des trottoirs en ville",
    ),
    detail: join(
      text(
        "Убирает густые участки травы на газонах, в парках и вдоль дорог в городских районах (центр, порт, побережье, аэропорт).",
        "Прибирає густі ділянки трави на газонах, у парках і вздовж доріг у міських районах (центр, порт, узбережжя, аеропорт).",
        "Removes the dense grass patches on lawns, in parks and along roads in the city districts (downtown, port, coast, airport).",
        "Entfernt die dichten Grasflächen auf Rasen, in Parks und entlang von Straßen in den Stadtvierteln (Zentrum, Hafen, Küste, Flughafen).",
        "Usuwa gęste kępy trawy na trawnikach, w parkach i wzdłuż dróg w dzielnicach miasta (centrum, port, wybrzeże, lotnisko).",
        "Supprime les touffes d’herbe dense des pelouses, des parcs et des routes dans les quartiers de la ville (centre, port, littoral, aéroport).",
      ),
      LAWN_GREEN,
      text(
        "Модели сорняков общие для всей карты, поэтому сорняки у стен и тротуаров исчезают и за городом.",
        "Моделі бур'янів спільні для всієї мапи, тому бур'яни біля стін і тротуарів зникають і за містом.",
        "The weed models are shared across the whole map, so weeds by walls and pavements disappear outside the city too.",
        "Die Unkraut-Modelle gelten für die ganze Karte, daher verschwindet Unkraut an Wänden und Gehwegen auch außerhalb der Stadt.",
        "Modele chwastów są wspólne dla całej mapy, więc chwasty przy ścianach i chodnikach znikają także poza miastem.",
        "Les modèles de mauvaises herbes sont communs à toute la carte\u00a0: celles des murs et des trottoirs disparaissent donc aussi hors de la ville.",
      ),
    ),
  },
  {
    id: "lawn-hills",
    icon: "tree",
    fps: "more",
    source: "files",
    summary: text(
      "Густая трава газонов в районах на холмах вокруг города",
      "Густа трава газонів у районах на пагорбах навколо міста",
      "Dense lawn grass in the hill districts around the city",
      "Dichtes Rasengras in den Hügelvierteln rund um die Stadt",
      "Gęsta trawa trawników w dzielnicach na wzgórzach wokół miasta",
      "Herbe dense des pelouses dans les quartiers de collines autour de la ville",
    ),
    detail: join(
      text(
        "Убирает густые участки травы на газонах, в садах и вдоль дорог в районах на холмах вокруг города.",
        "Прибирає густі ділянки трави на газонах, у садах і вздовж доріг у районах на пагорбах навколо міста.",
        "Removes the dense grass patches on lawns, in gardens and along roads in the hill districts around the city.",
        "Entfernt die dichten Grasflächen auf Rasen, in Gärten und entlang von Straßen in den Hügelvierteln rund um die Stadt.",
        "Usuwa gęste kępy trawy na trawnikach, w ogrodach i wzdłuż dróg w dzielnicach na wzgórzach wokół miasta.",
        "Supprime les touffes d’herbe dense des pelouses, des jardins et des routes dans les quartiers de collines autour de la ville.",
      ),
      LAWN_GREEN,
    ),
  },
  {
    id: "lawn-country",
    icon: "tree",
    fps: "more",
    source: "files",
    summary: text(
      "Густая трава газонов, полей и обочин за городом",
      "Густа трава газонів, полів і узбіч за містом",
      "Dense grass of lawns, fields and verges in the countryside",
      "Dichtes Gras von Rasen, Feldern und Straßenrändern auf dem Land",
      "Gęsta trawa trawników, pól i poboczy poza miastem",
      "Herbe dense des pelouses, champs et bas-côtés de la campagne",
    ),
    detail: join(
      text(
        "Убирает густые участки травы на газонах, в посёлках, на полях и вдоль дорог за городом.",
        "Прибирає густі ділянки трави на газонах, у селищах, на полях і вздовж доріг за містом.",
        "Removes the dense grass patches on lawns, in villages, on fields and along roads outside the city.",
        "Entfernt die dichten Grasflächen auf Rasen, in Dörfern, auf Feldern und entlang von Straßen außerhalb der Stadt.",
        "Usuwa gęste kępy trawy na trawnikach, we wsiach, na polach i wzdłuż dróg poza miastem.",
        "Supprime les touffes d’herbe dense des pelouses, des villages, des champs et des routes hors de la ville.",
      ),
      LAWN_GREEN,
    ),
  },
  {
    id: "litter-bins",
    icon: "trash",
    fps: "some",
    source: "files",
    summary: text(
      "Уличные урны и баки",
      "Вуличні урни й баки",
      "Street bins",
      "Straßenmülleimer",
      "Uliczne kosze",
      "Poubelles de rue",
    ),
    detail: join(
      text(
        "Убирает уличные урны и баки. У части из них вместе с моделью уходит и столкновение: там, где стояла урна, можно пройти.",
        "Прибирає вуличні урни й баки. У частини з них разом із моделлю зникає й зіткнення: там, де стояла урна, можна пройти.",
        "Removes street bins. For some of them the collision goes with the model: you can walk where the bin stood.",
        "Entfernt Straßenmülleimer. Bei einem Teil verschwindet mit dem Modell auch die Kollision: Wo die Tonne stand, kann man hindurchgehen.",
        "Usuwa uliczne kosze. U części z nich razem z modelem znika kolizja: tam, gdzie stał kosz, można przejść.",
        "Supprime les poubelles de rue. Pour une partie d’entre elles, la collision part avec le modèle\u00a0: on peut passer là où se trouvait la poubelle.",
      ),
      DUMPSTERS,
    ),
  },
  {
    id: "litter-bags",
    icon: "package",
    fps: "some",
    source: "files",
    summary: text(
      "Мешки с мусором, груды картона и мусорные тележки",
      "Мішки зі сміттям, купи картону й сміттєві візки",
      "Bin bags, cardboard piles and waste trolleys",
      "Müllsäcke, Pappstapel und Müllwagen",
      "Worki ze śmieciami, stosy kartonów i wózki na śmieci",
      "Sacs-poubelle, tas de cartons et chariots à déchets",
    ),
    detail: join(
      text(
        "Убирает мешки с мусором, груды картона и мусорные тележки.",
        "Прибирає мішки зі сміттям, купи картону й сміттєві візки.",
        "Removes bin bags, cardboard piles and waste trolleys.",
        "Entfernt Müllsäcke, Pappstapel und Müllwagen.",
        "Usuwa worki ze śmieciami, stosy kartonów i wózki na śmieci.",
        "Supprime les sacs-poubelle, tas de cartons et chariots à déchets.",
      ),
      DUMPSTERS,
    ),
  },
  shop(
    "shelf-store",
    text(
      "Полки 24/7 пустеют: еда, сигареты, сладости",
      "Полиці 24/7 порожніють: їжа, цигарки, солодощі",
      "24/7 shelves stand empty: food, cigarettes, sweets",
      "Regale im 24/7 stehen leer: Essen, Zigaretten, Süßigkeiten",
      "Półki w 24/7 pustoszeją: jedzenie, papierosy, słodycze",
      "Les rayons des 24/7 se vident\u00a0: nourriture, cigarettes, confiseries",
    ),
    text(
      "В магазинах 24/7 убрано всё, что продаётся: продукты, напитки, бутылки, сигареты, сладости, пончики, фрукты, журналы и газеты, лотерея, аптечные товары и коробки. Полки, холодильники, прилавки, лампы, плакаты и автоматы остаются. Бутылки виски, шампанского и коньяка пропадают и в барах, лосьоны и ведёрко — на пляжных лотках.",
      "У магазинах 24/7 прибрано все, що продається: продукти, напої, пляшки, цигарки, солодощі, пончики, фрукти, журнали й газети, лотерею, аптечні товари та коробки. Полиці, холодильники, прилавки, лампи, плакати й автомати лишаються. Пляшки віскі, шампанського й коньяку зникають і в барах, лосьйони та відерце — на пляжних лотках.",
      "In 24/7 stores everything that is sold is gone: groceries, drinks, bottles, cigarettes, sweets, doughnuts, fruit, magazines and newspapers, lottery and pharmacy goods, and boxes. Shelves, fridges, counters, lamps, posters and machines stay. The whisky, champagne and cognac bottles also disappear in bars, the lotions and the bucket on beach stalls.",
      "In 24/7-Läden fehlt alles, was verkauft wird: Lebensmittel, Getränke, Flaschen, Zigaretten, Süßigkeiten, Donuts, Obst, Zeitschriften und Zeitungen, Lotterie, Apothekenwaren und Kartons. Regale, Kühlschränke, Theken, Lampen, Poster und Automaten bleiben. Die Flaschen mit Whisky, Champagner und Cognac verschwinden auch in Bars, die Lotionen und der Eimer an Strandständen.",
      "W sklepach 24/7 znika wszystko, co się sprzedaje: jedzenie, napoje, butelki, papierosy, słodycze, pączki, owoce, czasopisma i gazety, loteria, towary apteczne i kartony. Półki, lodówki, lady, lampy, plakaty i automaty zostają. Butelki whisky, szampana i koniaku znikają także w barach, a balsamy i wiaderko na plażowych straganach.",
      "Dans les 24/7, tout ce qui se vend disparaît\u00a0: produits alimentaires, boissons, bouteilles, cigarettes, confiseries, beignets, fruits, magazines et journaux, loterie, articles de pharmacie et cartons. Les rayons, frigos, comptoirs, lampes, affiches et distributeurs restent. Les bouteilles de whisky, de champagne et de cognac disparaissent aussi dans les bars, les lotions et le seau sur les étals de plage.",
    ),
    true,
  ),
  shop(
    "shelf-gas",
    text(
      "Полки и холодильники в магазинах на заправках пустеют",
      "Полиці й холодильники в магазинах на заправках порожніють",
      "Shelves and fridges in gas station shops stand empty",
      "Regale und Kühlschränke in Tankstellenshops stehen leer",
      "Półki i lodówki w sklepach na stacjach pustoszeją",
      "Les rayons et frigos des boutiques de stations-service se vident",
    ),
    text(
      "В магазинах на заправках убраны продукты, напитки из холодильников, пончики, журналы и сладости у кассы.",
      "У магазинах на заправках прибрано продукти, напої з холодильників, пончики, журнали й солодощі біля каси.",
      "In gas station shops the groceries, fridge drinks, doughnuts, magazines and the sweets by the till are gone.",
      "In Tankstellenshops fehlen Lebensmittel, Kühlschrankgetränke, Donuts, Zeitschriften und die Süßigkeiten an der Kasse.",
      "W sklepach na stacjach znikają jedzenie, napoje z lodówek, pączki, czasopisma i słodycze przy kasie.",
      "Dans les boutiques des stations-service, les produits alimentaires, boissons des frigos, beignets, magazines et confiseries près de la caisse disparaissent.",
    ),
    true,
  ),
  shop(
    "shelf-liquor",
    text(
      "Бутылки, пиво, сигареты и снеки в алкомаркетах исчезают",
      "Пляшки, пиво, цигарки й снеки в алкомаркетах зникають",
      "Bottles, beer, cigarettes and snacks in liquor stores disappear",
      "Flaschen, Bier, Zigaretten und Snacks in Spirituosenläden verschwinden",
      "Butelki, piwo, papierosy i przekąski w sklepach monopolowych znikają",
      "Les bouteilles, bières, cigarettes et snacks des magasins d’alcool disparaissent",
    ),
    text(
      "В алкомаркетах убрано всё, что продаётся: бутылки, пиво, сигареты, чипсы и сладости на полках, напитки в холодильнике, коробки и подсобные товары. Полки, холодильники, прилавки и ценники остаются. Бутылки, пиво и напитки в холодильниках пропадают и в барах, остальное в барах и клубах не затрагивается.",
      "В алкомаркетах прибрано все, що продається: пляшки, пиво, цигарки, чипси й солодощі на полицях, напої в холодильнику, коробки й підсобні товари. Полиці, холодильники, прилавки й цінники лишаються. Пляшки, пиво й напої в холодильниках зникають і в барах, решта в барах і клубах не зачіпається.",
      "In liquor stores everything that is sold is gone: the bottles, beer, cigarettes, crisps and sweets on the shelves, the drinks in the fridge, boxes and the stockroom goods. Shelves, fridges, counters and price boards stay. The bottles, beer and fridge drinks also disappear in bars, the rest of the bars and clubs is not touched.",
      "In Spirituosenläden fehlt alles, was verkauft wird: Flaschen, Bier, Zigaretten, Chips und Süßigkeiten in den Regalen, die Getränke im Kühlschrank, Kartons und die Lagerware. Regale, Kühlschränke, Theken und Preistafeln bleiben. Flaschen, Bier und Kühlschrankgetränke verschwinden auch in Bars, der Rest von Bars und Clubs bleibt unberührt.",
      "W sklepach monopolowych znika wszystko, co się sprzedaje: butelki, piwo, papierosy, chipsy i słodycze na półkach, napoje w lodówce, kartony i towary z zaplecza. Półki, lodówki, lady i cenniki zostają. Butelki, piwo i napoje z lodówek znikają także w barach, reszta barów i klubów nie jest zmieniana.",
      "Dans les magasins d’alcool, tout ce qui se vend disparaît\u00a0: bouteilles, bières, cigarettes, chips et confiseries des rayons, boissons du frigo, cartons et marchandises de la réserve. Les rayons, frigos, comptoirs et tableaux de prix restent. Les bouteilles, bières et boissons des frigos disparaissent aussi dans les bars, le reste des bars et clubs n’est pas touché.",
    ),
    true,
  ),
  shop(
    "shelf-binco",
    text(
      "Одежда на вешалках и маски в Binco и Discount Store пропадают",
      "Одяг на вішалках і маски в Binco й Discount Store зникають",
      "Clothes on racks and masks in Binco and Discount Store disappear",
      "Kleidung auf Ständern und Masken in Binco und Discount Store verschwinden",
      "Odzież na wieszakach i maski w Binco i Discount Store znikają",
      "Les vêtements sur cintres et les masques de Binco et Discount Store disparaissent",
    ),
    text(
      "В Binco и Discount Store убрано всё, что продаётся: одежда на вешалках, полках и витринах, маски, коробки с бельём и коробки у кассы. Вешалки, полки, стены, двери и кассы остаются. Тёмные пятна на стенах от вещей пропадают вместе с ними. Майки, коробки и одежда на щитах уличных лотков в Венисе тоже убраны, стойки и столы остаются.",
      "У Binco й Discount Store прибрано все, що продається: одяг на вішалках, полицях і вітринах, маски, коробки з білизною та коробки біля каси. Вішалки, полиці, стіни, двері й каси лишаються. Темні плями на стінах від речей зникають разом з ними. Футболки, коробки й одяг на щитах вуличних наметів у Венісі теж прибрано, стійки й столи лишаються.",
      "In Binco and Discount Store everything that is sold is gone: the clothes on racks, shelves and displays, masks, underwear boxes and the boxes by the till. Hangers, shelves, walls, doors and tills stay. The dark stains on the walls left by the items disappear with them. T-shirts, boxes and the clothes shown on the boards of the street stalls in Venice are gone too; the stands and tables stay.",
      "In Binco und Discount Store fehlt alles, was verkauft wird: Kleidung auf Ständern, in Regalen und in Vitrinen, Masken, Wäscheboxen und die Kartons an der Kasse. Bügel, Regale, Wände, Türen und Kassen bleiben. Die dunklen Flecken an den Wänden von den Sachen verschwinden mit ihnen. T-Shirts, Kartons und die auf den Tafeln der Straßenstände in Venice abgebildete Kleidung fehlen ebenfalls, Ständer und Tische bleiben.",
      "W Binco i Discount Store znika wszystko, co się sprzedaje: odzież na wieszakach, półkach i w gablotach, maski, pudełka z bielizną i kartony przy kasie. Wieszaki, półki, ściany, drzwi i kasy zostają. Ciemne plamy na ścianach po rzeczach znikają razem z nimi. Koszulki, pudełka i ubrania z tablic ulicznych stoisk w Venice też znikają, stojaki i stoły zostają.",
      "Chez Binco et Discount Store, tout ce qui se vend disparaît\u00a0: vêtements sur cintres, étagères et vitrines, masques, boîtes de sous-vêtements et cartons près de la caisse. Les cintres, étagères, murs, portes et caisses restent. Les taches sombres sur les murs laissées par les articles disparaissent avec eux. Les t-shirts, cartons et vêtements représentés sur les panneaux des stands de rue de Venice disparaissent aussi\u00a0; les présentoirs et tables restent.",
    ),
  ),
  shop(
    "shelf-suburban",
    text(
      "Одежда, обувь и витрины в Suburban пропадают",
      "Одяг, взуття й вітрини в Suburban зникають",
      "Clothes, shoes and displays in Suburban disappear",
      "Kleidung, Schuhe und Vitrinen in Suburban verschwinden",
      "Odzież, buty i gabloty w Suburban znikają",
      "Les vêtements, chaussures et vitrines de Suburban disparaissent",
    ),
    text(
      "В Suburban убрано всё, что продаётся: одежда на вешалках и полках, куртки, рубашки, брюки, обувные коробки, парфюмерия и мелочи на витринах. Вешалки, полки, стены, двери и касса остаются. Тёмные пятна на стенах от вещей пропадают вместе с ними.",
      "У Suburban прибрано все, що продається: одяг на вішалках і полицях, куртки, сорочки, штани, взуттєві коробки, парфумерію й дрібниці на вітринах. Вішалки, полиці, стіни, двері й каса лишаються. Темні плями на стінах від речей зникають разом з ними.",
      "In Suburban everything that is sold is gone: the clothes on racks and shelves, jackets, shirts, trousers, shoe boxes, perfume and small items on the displays. Hangers, shelves, walls, doors and the till stay. The dark stains on the walls left by the items disappear with them.",
      "In Suburban fehlt alles, was verkauft wird: Kleidung auf Ständern und Regalen, Jacken, Hemden, Hosen, Schuhkartons, Parfüm und Kleinkram in den Vitrinen. Bügel, Regale, Wände, Türen und die Kasse bleiben. Die dunklen Flecken an den Wänden von den Sachen verschwinden mit ihnen.",
      "W Suburban znika wszystko, co się sprzedaje: odzież na wieszakach i półkach, kurtki, koszule, spodnie, pudełka po butach, perfumy i drobiazgi w gablotach. Wieszaki, półki, ściany, drzwi i kasa zostają. Ciemne plamy na ścianach po rzeczach znikają razem z nimi.",
      "Chez Suburban, tout ce qui se vend disparaît\u00a0: vêtements sur cintres et étagères, vestes, chemises, pantalons, boîtes à chaussures, parfums et petits objets des vitrines. Les cintres, étagères, murs, portes et la caisse restent. Les taches sombres sur les murs laissées par les articles disparaissent avec eux.",
    ),
  ),
  shop(
    "shelf-ponsonbys",
    text(
      "Дорогая одежда, очки и украшения на витринах пропадают",
      "Дорогий одяг, окуляри й прикраси на вітринах зникають",
      "Expensive clothes, glasses and jewellery on the displays disappear",
      "Teure Kleidung, Brillen und Schmuck in den Vitrinen verschwinden",
      "Droga odzież, okulary i biżuteria w gablotach znikają",
      "Les vêtements de luxe, lunettes et bijoux des vitrines disparaissent",
    ),
    text(
      "В Ponsonbys убрано всё, что продаётся: костюмы, одежда, обувь, шарфы, галстуки, сумки, коробки, очки, часы и косметика на витринах и полках; везде в игре пропадают стойки с очками и украшение на витрине. Витрины, стойки, швейная машинка, стены и двери остаются.",
      "У Ponsonbys прибрано все, що продається: костюми, одяг, взуття, шарфи, краватки, сумки, коробки, окуляри, годинники й косметику на вітринах і полицях; усюди в грі зникають стійки з окулярами й прикраса на вітрині. Вітрини, стійки, швейна машинка, стіни й двері лишаються.",
      "In Ponsonbys everything that is sold is gone: suits, clothes, shoes, scarves, ties, bags, boxes, glasses, watches and cosmetics on displays and shelves; everywhere in the game the glasses stands and the jewellery display piece disappear. Display cases, racks, the sewing machine, walls and doors stay.",
      "In Ponsonbys fehlt alles, was verkauft wird: Anzüge, Kleidung, Schuhe, Schals, Krawatten, Taschen, Kartons, Brillen, Uhren und Kosmetik in Vitrinen und Regalen; überall im Spiel verschwinden Brillenständer und das Schmuckstück in der Vitrine. Vitrinen, Ständer, die Nähmaschine, Wände und Türen bleiben.",
      "W Ponsonbys znika wszystko, co się sprzedaje: garnitury, odzież, buty, szale, krawaty, torby, pudełka, okulary, zegarki i kosmetyki w gablotach i na półkach; w całej grze znikają stojaki z okularami i ozdoba w gablocie. Gabloty, stojaki, maszyna do szycia, ściany i drzwi zostają.",
      "Chez Ponsonbys, tout ce qui se vend disparaît\u00a0: costumes, vêtements, chaussures, foulards, cravates, sacs, boîtes, lunettes, montres et cosmétiques des vitrines et étagères\u00a0; partout dans le jeu, les présentoirs à lunettes et la pièce de bijouterie en vitrine disparaissent. Les vitrines, présentoirs, la machine à coudre, les murs et les portes restent.",
    ),
  ),
  shop(
    "shelf-guns",
    text(
      "Оружие на стенах и коробки патронов в оружейных пропадают",
      "Зброя на стінах і коробки патронів у збройових зникають",
      "Wall guns and ammo boxes in gun shops disappear",
      "Waffen an den Wänden und Munitionskisten in Waffenläden verschwinden",
      "Broń na ścianach i pudełka z amunicją w sklepach z bronią znikają",
      "Les armes aux murs et les boîtes de munitions des armureries disparaissent",
    ),
    text(
      "В Ammu-Nation убрано всё, что продаётся: оружие на стенах и витринах, гранаты, патроны, одежда, обувь и снаряжение, кейсы и ножи на подставках; коробки патронов и кейсы пропадают и вне магазинов. Полки, стенды, стены и двери остаются.",
      "В Ammu-Nation прибрано все, що продається: зброю на стінах і вітринах, гранати, патрони, одяг, взуття й спорядження, кейси й ножі на підставках; коробки патронів і кейси зникають і поза магазинами. Полиці, стенди, стіни й двері лишаються.",
      "In Ammu-Nation everything that is sold is gone: the guns on walls and displays, grenades, ammunition, clothes, boots and gear, gun cases and knives on stands; ammo boxes and cases also disappear outside shops. Shelves, stands, walls and doors stay.",
      "In Ammu-Nation fehlt alles, was verkauft wird: Waffen an Wänden und in Vitrinen, Granaten, Munition, Kleidung, Stiefel und Ausrüstung, Waffenkoffer und Messer auf Ständern; Munitionskisten und Koffer verschwinden auch außerhalb der Läden. Regale, Ständer, Wände und Türen bleiben.",
      "W Ammu-Nation znika wszystko, co się sprzedaje: broń na ścianach i w gablotach, granaty, amunicja, odzież, buty i wyposażenie, walizki na broń i noże na stojakach; pudełka i walizki znikają także poza sklepami. Półki, stojaki, ściany i drzwi zostają.",
      "Chez Ammu-Nation, tout ce qui se vend disparaît\u00a0: armes aux murs et en vitrine, grenades, munitions, vêtements, bottes et équipement, mallettes d’armes et couteaux sur présentoirs\u00a0; boîtes et mallettes disparaissent aussi hors des magasins. Les étagères, présentoirs, murs et portes restent.",
    ),
  ),
]);

const BY_ID = new Map(FINE_LAYERS.map((layer) => [layer.id, layer]));

/** Описания слоёв по id, в том порядке, как их просят (место слоя в общем списке задаёт `layers.js`). */
export function fineLayers(...ids) {
  return ids.map((id) => {
    const layer = BY_ID.get(id);
    if (!layer) throw new Error(`Нет описания слоя «${id}».`);
    return layer;
  });
}
