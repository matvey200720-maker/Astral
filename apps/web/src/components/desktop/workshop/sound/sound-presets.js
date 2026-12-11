/*
 * Готовые звуки: по шестнадцать на каждую группу стволов и на каждую часть
 * тела.
 *
 * С них начинают, а не заканчивают: готовый звук ставит источник и ручки, и
 * дальше человек подкручивает их под себя — плитка не «состояние», а
 * отправная точка, как готовые виды неба.
 *
 * ОРУЖИЕ. Самые скачиваемые звуковые моды для RP-серверов — не «новые
 * выстрелы», а тот же выстрел игры, только тише, глуше и «как с глушителем»
 * (Silenced Sounds, «Тихие звуки оружия», «Глухие звуки» — десятки тысяч
 * скачиваний каждый). Поэтому готовые звуки ствола — это его собственный
 * голос из игры игрока, обработанный: у каждого ствола он свой, а обработка
 * настроена по группе — дробовику «Мощный» даёт больше низа, снайперской
 * «Далёкий» — хвост вдвое длиннее.
 *
 * Вторая восьмёрка у каждой группы — выстрелы-фантазии (`sound-synth.js`):
 * бластер, лазер, плазма, рельсотрон, 8-бит, водяной пистолет и другие по
 * мотивам аркадных и мультяшных шутеров — для тех, кому нужно весело, а не
 * реалистично. Набор у группы свой: снайперской — рельсотрон и гром, ПП —
 * импульс и тесла, дробовику — пушка и конфетти, и тон подогнан под ствол.
 *
 * ПОПАДАНИЯ. Своей дорожки «попадания в голову» у игры нет — удар собран из
 * слоёв, и звук человека встаёт вместо них. Готовые звуки попадания — синтез
 * (`sound-synth.js`): колокольчик, дзынь каски, хитмаркер, треск щита, крит
 * и остальные по мотивам того, что просят в сообществе, собранные заново.
 */

const preset = (id, title, hint, source, fx = {}) =>
  Object.freeze({
    id,
    title,
    hint,
    source: Object.freeze(source),
    fx: Object.freeze(fx),
  });

const ORIGINAL = Object.freeze({ kind: "original" });
const synth = (recipe) => Object.freeze({ kind: "synth", recipe });

/*
 * Восемь обработок голоса ствола. Числа — ручки `sound-fx.js`; поправки групп
 * ниже перекрывают их по имени.
 */
const WEAPON_ARCHETYPES = Object.freeze([
  ["quiet", "Тихий", "Тот же выстрел, заметно тише — не режет уши в долгой перестрелке", { gain: -12, muffle: 12 }],
  ["muffled", "Глухой", "Верх срезан, низ остался: выстрел будто из-за стены", { muffle: 58, treble: -6, bass: 2, gain: -4 }],
  ["suppressed", "С глушителем", "Короткий приглушённый хлопок вместо раската", { muffle: 72, treble: -10, bass: -2, gain: -16 }],
  ["distant", "Далёкий", "Как стреляют за кварталом: глуше, тише и с эхом улицы", { muffle: 50, gain: -9, echo: 40, room: 2.2, bass: -5 }],
  ["punchy", "Мощный", "Больше низа и плотности — выстрел бьёт в грудь", { bass: 6, drive: 30, gain: 1, treble: 2 }],
  ["crisp", "Звонкий", "Яркий щелчок и чёткая атака, низ приглушён", { treble: 7, bass: -3, drive: 12 }],
  ["cinematic", "Как в кино", "Плотный выстрел с широким хвостом, как в боевике", { bass: 5, echo: 24, room: 1.6, drive: 18 }],
  ["blaster", "Бластер", "Синтезированный выстрел из фантастики — для веселья", { gain: -3 }],
]);

/* Поправки групп: те же восемь, но по-своему для каждой. */
const GROUP_TUNING = Object.freeze({
  pistols: {
    suppressed: { muffle: 78, gain: -18 },
    punchy: { bass: 5, drive: 26 },
  },
  smg: {
    quiet: { gain: -13 },
    crisp: { treble: 8 },
  },
  rifles: {
    distant: { room: 2.6 },
  },
  shotguns: {
    punchy: { bass: 8, drive: 40, gain: 0 },
    muffled: { muffle: 52, bass: 4 },
    cinematic: { bass: 7, room: 1.9 },
  },
  snipers: {
    distant: { echo: 52, room: 3.4, muffle: 44 },
    cinematic: { echo: 34, room: 2.8, bass: 6 },
    suppressed: { muffle: 70, gain: -15 },
  },
  mg: {
    punchy: { bass: 7, drive: 34 },
    quiet: { gain: -14 },
  },
  heavy: {
    punchy: { bass: 9, drive: 45, gain: 0 },
    distant: { echo: 55, room: 3.6 },
  },
});

/* Названия, которые у группы звучат точнее общих. */
const GROUP_TITLES = Object.freeze({
  snipers: { distant: ["Далёкий раскат", "Выстрел с другого конца долины — долгий хвост эха"] },
  shotguns: { punchy: ["Мощный залп", "Дробь с тяжёлым низом, как в упор"] },
  heavy: { punchy: ["Тяжёлый удар", "Низ и плотность на пределе — стены дрожат"] },
});

export const WEAPON_PRESET_GROUPS = Object.freeze([
  "pistols",
  "smg",
  "rifles",
  "shotguns",
  "snipers",
  "mg",
  "heavy",
]);

/*
 * Выстрелы-фантазии групп: `[рецепт, название, пояснение, ручки]`. Тон
 * (`pitch`) подгоняет рецепт под ствол: у пулемёта ниже, у ПП выше.
 */
const WEAPON_FANTASIES = Object.freeze({
  pistols: [
    ["laser", "Лазерный пистолет", "Короткий «пиу» из фантастики", {}],
    ["plasma", "Плазма", "Густой булькающий заряд", {}],
    ["space-ray", "Луч пришельцев", "Дрожащий луч из старых фильмов про летающие тарелки", { gain: -2 }],
    ["chiptune", "8-бит", "Выстрел из старой приставки", { gain: -4 }],
    ["toy", "Игрушечный", "Щелчок и пружинка — пистолет из магазина игрушек", { gain: -2 }],
    ["water", "Водный пистолет", "Брызги вместо выстрела — для летних перестрелок", { gain: -3 }],
    ["nailgun", "Гвоздомёт", "Пневматический удар и звон гвоздя", {}],
    ["confetti", "Хлопушка", "Хлопок и искры конфетти — праздник на районе", { gain: -2 }],
  ],
  smg: [
    ["pulse", "Импульсный", "Сухая тройная отсечка, как у импульсных винтовок", {}],
    ["laser", "Лазер", "Быстрые лазерные «пиу» очередью", { pitch: 2 }],
    ["tesla", "Тесла", "Трескучий электрический разряд", { gain: -2 }],
    ["chiptune", "8-бит", "Очередь из старой приставки", { gain: -4, pitch: 2 }],
    ["robot", "Робот", "Скрежещущий выстрел боевого робота", { pitch: 2 }],
    ["airgun", "Пневматика", "Мягкие пневмохлопки вместо пороха", {}],
    ["paintball", "Пейнтбол", "Шлепки шариков с краской", {}],
    ["toy", "Трещотка", "Игрушечная трещотка — несерьёзно и громко", { pitch: 3 }],
  ],
  rifles: [
    ["pulse", "Импульсная винтовка", "Тройная отсечка с плотным низом", { pitch: -2, bass: 3 }],
    ["plasma", "Плазменная", "Тяжёлые сгустки плазмы", { pitch: -2 }],
    ["laser", "Лазерная", "Лазер с эхом, как в космическом бою", { pitch: -3, echo: 14 }],
    ["tesla", "Электро", "Разряд за разрядом", {}],
    ["space-ray", "Луч пришельцев", "Дрожащий луч, съезжающий вниз", { pitch: -2 }],
    ["robot", "Робот", "Механический скрежет", {}],
    ["chiptune", "8-бит", "Автомат из аркадного автомата", { gain: -4, pitch: -3 }],
    ["paintball", "Пейнтбол", "Шарики с краской вместо пуль", { pitch: -2 }],
  ],
  shotguns: [
    ["cannon", "Пушка", "Корабельная пушка вместо дроби", {}],
    ["thunder", "Гром", "Раскат грома на каждый выстрел", {}],
    ["sonic", "Звуковой удар", "Упругая волна — будто лопнул воздух", {}],
    ["plasma", "Плазменный залп", "Широкий заряд с перегрузом", { pitch: -5, drive: 20 }],
    ["confetti", "Конфетти", "Хлопушка с праздника, дробью конфетти", {}],
    ["water", "Водяная бомба", "Тяжёлый плюх вместо залпа", { pitch: -5 }],
    ["chiptune", "8-бит взрыв", "Взрыв из старой приставки", { gain: -3, pitch: -7 }],
    ["toy", "Пробковое ружьё", "Хлопок пробки и пружина", { pitch: -2 }],
  ],
  snipers: [
    ["railgun", "Рельсотрон", "Взвизг заряда, хлёсткий выстрел и звон металла", {}],
    ["thunder", "Гром", "Выстрел, который слышно на весь штат", {}],
    ["sonic", "Звуковой удар", "Щелчок сверхзвука и упругий низ", {}],
    ["laser", "Лазерный луч", "Долгий луч с эхом над долиной", { pitch: -5, echo: 30, room: 2.4 }],
    ["plasma", "Плазменная", "Тяжёлый сгусток с хвостом", { pitch: -4, echo: 20 }],
    ["crossbow", "Арбалет", "Звон тетивы и глухой стук болта", {}],
    ["space-ray", "Луч пришельцев", "Дрожащий луч из фантастики", { pitch: -3 }],
    ["chiptune", "8-бит", "Снайперка из аркадного автомата", { gain: -4, pitch: -5 }],
  ],
  mg: [
    ["pulse", "Импульсный пулемёт", "Сухие импульсы стеной", { pitch: -3 }],
    ["laser", "Лазерный пулемёт", "Поток лазерных «пиу»", { pitch: -1 }],
    ["tesla", "Тесла", "Непрерывный треск разрядов", {}],
    ["plasma", "Плазма", "Сгустки плазмы очередью", { pitch: -3 }],
    ["robot", "Робот", "Боевой робот на полном ходу", {}],
    ["chiptune", "8-бит", "Пулемёт из старой приставки", { gain: -4, pitch: -2 }],
    ["airgun", "Пневматика", "Пневмохлопки очередью", { pitch: -2 }],
    ["toy", "Трещотка", "Игрушечная трещотка — несерьёзно и громко", {}],
  ],
  heavy: [
    ["cannon", "Пушка", "Корабельная пушка", {}],
    ["thunder", "Гром", "Раскат грома при каждом залпе", {}],
    ["sonic", "Звуковой удар", "Упругая волна вместо хлопка", {}],
    ["plasma", "Плазменная граната", "Тяжёлый булькающий заряд", { pitch: -6 }],
    ["space-ray", "Луч пришельцев", "Низкий дрожащий луч", { pitch: -6 }],
    ["confetti", "Конфетти-пушка", "Хлопушка размером с гранатомёт", { pitch: -3 }],
    ["water", "Водяная бомба", "Тяжёлый плюх", { pitch: -6 }],
    ["chiptune", "8-бит взрыв", "Взрыв из старой приставки", { gain: -3, pitch: -8 }],
  ],
});

export const WEAPON_PRESETS = Object.freeze(
  Object.fromEntries(
    WEAPON_PRESET_GROUPS.map((group) => [
      group,
      Object.freeze([
        ...WEAPON_ARCHETYPES.map(([id, title, hint, fx]) => {
          const [ownTitle, ownHint] = GROUP_TITLES[group]?.[id] || [title, hint];
          return preset(
            `${group}:${id}`,
            ownTitle,
            ownHint,
            id === "blaster" ? synth("blaster") : ORIGINAL,
            { ...fx, ...(GROUP_TUNING[group]?.[id] || {}) },
          );
        }),
        ...WEAPON_FANTASIES[group].map(([recipe, title, hint, fx]) =>
          preset(`${group}:${recipe}`, title, hint, synth(recipe), fx),
        ),
      ]),
    ]),
  ),
);

export const HIT_PRESETS = Object.freeze({
  head: Object.freeze([
    preset("head:bell", "Колокольчик", "Чистый звон на каждый хедшот — слышно сквозь любую перестрелку", synth("bell"), { gain: -2 }),
    preset("head:helmet", "Дзынь", "Металлический удар, как по каске", synth("helmet-ding"), { gain: -1 }),
    preset("head:headshot", "Хедшот", "Глухой удар и звонкий хвост — попадание не спутать", synth("headshot"), {}),
    preset("head:marker", "Хитмаркер", "Сухой щелчок, как отметка попадания в шутерах", synth("hitmarker"), { gain: -2 }),
    preset("head:glass", "Стекло", "Высокий хрустальный звон", synth("glass"), { gain: -3 }),
    preset("head:coin", "Монетка", "Звук 8-бит монетки — для тех, кто стреляет ради очков", synth("coin"), { gain: -6 }),
    preset("head:sonar", "Сонар", "Мягкий долгий пинг", synth("sonar"), { gain: -4 }),
    preset("head:gong", "Гонг", "Низкий металлический гул", synth("gong"), { gain: -3 }),
    preset("head:shield-break", "Щит сломан", "Стеклянный треск и падающая нота — как пробитый щит в королевской битве", synth("shield-break"), { gain: -2 }),
    preset("head:crit", "Крит", "Две ноты вверх: попал, и попал сильно", synth("crit"), { gain: -2 }),
    preset("head:double-ding", "Двойной дзынь", "Та же нота дважды — хедшот не спутать", synth("double-ding"), { gain: -3 }),
    preset("head:bonk", "Бонк", "Мультяшный удар по макушке", synth("bonk"), { gain: -2 }),
    preset("head:anvil", "Наковальня", "Тяжёлый металлический удар с гулом", synth("anvil"), { gain: -3 }),
    preset("head:sparkle", "Искры", "Звёздочки вверх — как бонус в аркаде", synth("sparkle"), { gain: -4 }),
    preset("head:level-up", "Новый уровень", "Восьмибитное арпеджио вверх", synth("level-up"), { gain: -5 }),
    preset("head:laser-hit", "Лазер", "Короткий падающий «пиу» со щелчком", synth("laser-hit"), { gain: -3 }),
  ]),
  body: Object.freeze([
    /* Первыми — звуки, которые слышно сквозь эхо выстрела и крик раненого
       (мерка по записи звука игры, 28.09.2026). */
    preset("body:ring", "Звон", "Чистый короткий звон — слышно сквозь эхо выстрела и крик", synth("body-ring"), { gain: -2 }),
    preset("body:thump-ring", "Удар со звоном", "Глухой удар и звон сверху — пробивается в любом бою", synth("thump-ring"), { gain: -2 }),
    preset("body:double-tick", "Двойной тик", "Два высоких тика подряд — не спутать с выстрелом", synth("double-tick"), { gain: -2 }),
    preset("body:chime", "Перезвон", "Две ноты вверх, мягко, но сквозь любую стрельбу", synth("hit-chime"), { gain: -3 }),
    preset("body:marker", "Хитмаркер", "Короткий щелчок на каждое попадание", synth("hitmarker"), { gain: -4 }),
    preset("body:click", "Щелчок", "Сухой клик, почти не мешает звуку боя", synth("click"), { gain: -6 }),
    preset("body:thud", "Глухой удар", "Низкий удар в корпус", synth("thud"), { gain: -2 }),
    preset("body:slap", "Шлепок", "Плотный мясистый шлепок", synth("slap"), { gain: -3 }),
    preset("body:crunch", "Хруст", "Хрусткий удар с треском", synth("crunch"), { gain: -4 }),
    preset("body:pop", "Поп", "Мягкий короткий хлопок", synth("pop"), { gain: -5 }),
    preset("body:knock", "Тук", "Деревянный стук, как по двери", synth("knock"), { gain: -4 }),
    preset("body:boom", "Глубокий бум", "Тяжёлый низкий удар", synth("deep-boom"), { gain: -3 }),
    preset("body:shield-hit", "Щит", "Тонкий стеклянный отзвук — попадание по щиту", synth("shield-hit"), { gain: -4 }),
    preset("body:armor", "Броня", "Металлический лязг пластины", synth("armor"), { gain: -4 }),
    preset("body:punch", "Кулак", "Глухой толчок и шлепок", synth("punch"), { gain: -3 }),
    preset("body:blip", "Блип", "Короткая высокая точка — почти не мешает бою", synth("blip"), { gain: -6 }),
    preset("body:zap", "Разряд", "Короткий треск тока", synth("zap"), { gain: -4 }),
    preset("body:bubble", "Пузырь", "Две капли вверх", synth("bubble"), { gain: -4 }),
    preset("body:chip-hit", "8-бит", "Попадание из старой приставки", synth("chip-hit"), { gain: -5 }),
    preset("body:whip", "Хлыст", "Взмах и щелчок на конце", synth("whip"), { gain: -4 }),
  ]),
});

/*
 * Шаблоны звука стволов для вида «на месте строки» (V1, только альфа; замечание владельца по альфе 154, п. 10): любой готовый
 * звук — любому стволу. Водный пистолет, гвоздомёт, игрушечный и остальные выстрелы-фантазии — синтез, ствол им не нужен
 * (`sound-kit-audio.js`: синтез рендерится одним буфером и ложится в банк того ствола, которому его поставили), поэтому у каждой
 * группы к своим готовым звукам добавлены рецепты соседних групп — с их названием и ручками (первое определение по порядку групп).
 * Свой рецепт группа держит со своей подстройкой. Ключ шаблона (`quiet`, `nailgun`) один на все группы: «Всё сразу» ставит
 * `${group}:${key}` каждому стволу. Прежний вид (release) по-прежнему берёт `WEAPON_PRESETS`.
 */
function borrowedFantasies(group) {
  const own = new Set(WEAPON_FANTASIES[group].map(([recipe]) => recipe));
  const taken = new Set();
  const borrowed = [];
  for (const source of WEAPON_PRESET_GROUPS) {
    if (source === group) continue;
    for (const [recipe, title, hint, fx] of WEAPON_FANTASIES[source]) {
      if (own.has(recipe) || taken.has(recipe)) continue;
      taken.add(recipe);
      borrowed.push(preset(`${group}:${recipe}`, title, hint, synth(recipe), fx));
    }
  }
  return borrowed;
}

export const WEAPON_TEMPLATES = Object.freeze(
  Object.fromEntries(
    WEAPON_PRESET_GROUPS.map((group) => [
      group,
      Object.freeze([...WEAPON_PRESETS[group], ...borrowedFantasies(group)]),
    ]),
  ),
);

/** Ключи шаблонов для «Всё сразу»: `{ key, title, hint }` — обработки голоса игры, затем все выстрелы-фантазии без повторов. */
export const WEAPON_TEMPLATE_KEYS = Object.freeze(
  (() => {
    const seen = new Set();
    const keys = [];
    const add = (key, title, hint) => {
      if (seen.has(key)) return;
      seen.add(key);
      keys.push(Object.freeze({ key, title, hint }));
    };
    for (const [key, title, hint] of WEAPON_ARCHETYPES) add(key, title, hint);
    for (const group of WEAPON_PRESET_GROUPS)
      for (const [key, title, hint] of WEAPON_FANTASIES[group]) add(key, title, hint);
    return keys;
  })(),
);

const ALL_PRESETS = new Map(
  [
    ...Object.values(WEAPON_TEMPLATES).flat(),
    ...Object.values(HIT_PRESETS).flat(),
  ].map((item) => [item.id, item]),
);

/** Готовый звук по id или null. */
export const findSoundPreset = (id) => ALL_PRESETS.get(String(id || "")) || null;

/** Шаблон `key` для группы ствола (`${group}:${key}`) или null. */
export const weaponTemplate = (group, key) => findSoundPreset(`${group}:${key}`);
