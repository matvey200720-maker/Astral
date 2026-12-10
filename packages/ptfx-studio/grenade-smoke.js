/*
 * «Дым от гранат» — своё семейство «Огня и взрывов» (владелец 09.12.2026:
 * «дым от гранат должен быть отдельно, и его ты выключаешь отдельно… если ты
 * просто дым выключаешь и у тебя дым от гранат пропадает — это неправильно»).
 *
 * КАК ЭТО В ИГРЕ. Дым гранат — шесть правил ядра `core.ypt` (сверено с ядром
 * Legacy 09.12.2026):
 *   • `exp_grd_grenade_smoke` — облако дымовой гранаты (explosionfx.dat,
 *     EXP_TAG_SMOKEGRENADE);
 *   • `exp_grd_bzgas_smoke` — газ BZ;
 *   • `proj_grenade_smoke` — дымный след летящей дымовой гранаты и газа BZ
 *     (TrailFx/PrimedFx в weapons.meta);
 *   • `env_smoke_grenade`, `weap_smoke_grenade` — дымовая граната сценариев;
 *   • `proj_grenade_trail` — дымный след осколочной гранаты и гранатомёта.
 * Их одиннадцать частиц больше ни одно правило ядра не рисует, но листы у них
 * — те же пять, что у общего «Дыма» (`ptfx_smoke_wispy_anim`, `…_new_plumes`,
 * `…_billow_anim_rgba`, `…_static_rgba`, `ptfx_ribbon_smoke`). Перекраска
 * листа «Дыма» красила бы и гранаты, а «Убрать дым» гасило бы их вместе.
 *
 * ЧТО ДЕЛАЕТ ASTRAL. У гранат — свои копии этих листов (`astral_gren_*`), а
 * шесть правил встают клонами под штатными именами (`YptEffectClones.SwapIn`
 * помощника, как воздушный пакет машины): клон — двоичная копия правила, его
 * частицы рисуют копии листов, штатное правило уходит под скрытое
 * `astral_gren_stock_<имя>` и возвращается снятием семейства. Имена правил игра
 * берёт из своих файлов и кода — клон под штатным именем она играет везде, где
 * играла штатное. Копия листа — штатные байты, перекрашенные настройкой
 * «Дыма от гранат» (та же `applyFamilyTint`, что у остальных семейств); у
 * нетронутого семейства — штатные байты как есть: гранаты остаются как в игре,
 * сколько бы ни перекрашивали общий «Дым».
 */

/** Приставка всего, что семейство кладёт в ядро: клоны, их частицы и копии листов. */
export const GRENADE_SMOKE_PREFIX = "astral_gren_";
/** Под этим именем штатное правило лежит в ядре, пока его имя занимает клон. */
export const GRENADE_SMOKE_HIDDEN_PREFIX = "astral_gren_stock_";
/** Возможность помощника RPF: правила гранат встают клонами под штатными именами. */
export const GRENADE_SMOKE_FEATURE = "effect-clone-grenade-smoke";

const copyName = (source) =>
  `${GRENADE_SMOKE_PREFIX}${source.replace(/^ptfx_/, "")}`;

/** Штатный лист → его копия у гранат. */
export const GRENADE_SMOKE_SOURCES = Object.freeze([
  "ptfx_smoke_wispy_anim",
  "ptfx_smoke_new_plumes",
  "ptfx_smoke_billow_anim_rgba",
  "ptfx_smoke_static_rgba",
  "ptfx_ribbon_smoke",
]);
export const GRENADE_SMOKE_COPIES = Object.freeze(
  Object.fromEntries(
    GRENADE_SMOKE_SOURCES.map((source) => [source, copyName(source)]),
  ),
);
/** Листы семейства — копии, в порядке штатных. */
export const GRENADE_SMOKE_TEXTURES = Object.freeze(
  GRENADE_SMOKE_SOURCES.map((source) => GRENADE_SMOKE_COPIES[source]),
);

const SOURCE_OF = new Map(
  GRENADE_SMOKE_SOURCES.map((source) => [GRENADE_SMOKE_COPIES[source], source]),
);

/** Штатный лист, с которого снята копия; `null` — это не копия гранат. */
export const grenadeSmokeSource = (name) =>
  SOURCE_OF.get(String(name || "").toLowerCase()) || null;

/** Правило игры → его частицы и листы, которые они рисуют. */
export const GRENADE_SMOKE_EFFECTS = Object.freeze(
  [
    [
      "exp_grd_grenade_smoke",
      { exp_grd_grenade_smoke_jet: "ptfx_smoke_new_plumes" },
    ],
    [
      "exp_grd_bzgas_smoke",
      {
        exp_grd_bzgas_smoke_haze: "ptfx_smoke_wispy_anim",
        exp_grd_bzgas_smoke_jet: "ptfx_smoke_wispy_anim",
        exp_grd_bzgas_fog: "ptfx_smoke_billow_anim_rgba",
      },
    ],
    [
      "proj_grenade_smoke",
      {
        proj_grenade_smoke_line: "ptfx_ribbon_smoke",
        proj_grenade_smoke: "ptfx_smoke_wispy_anim",
      },
    ],
    [
      "env_smoke_grenade",
      {
        env_smoke_grenade_wall: "ptfx_smoke_wispy_anim",
        env_smoke_grenade: "ptfx_smoke_wispy_anim",
      },
    ],
    [
      "weap_smoke_grenade",
      {
        weap_smoke_grenade_jet: "ptfx_smoke_wispy_anim",
        weap_smoke_grenade_haze: "ptfx_smoke_static_rgba",
      },
    ],
    ["proj_grenade_trail", { weap_gren_trails: "ptfx_ribbon_smoke" }],
  ].map(([stock, particles]) =>
    Object.freeze({
      stock,
      clone: `${GRENADE_SMOKE_PREFIX}${stock}`,
      hidden: `${GRENADE_SMOKE_HIDDEN_PREFIX}${stock}`,
      particles: Object.freeze({ ...particles }),
      textures: Object.freeze([...new Set(Object.values(particles))]),
    }),
  ),
);

/** Частица гранат → штатный лист, который она рисует. */
const PARTICLE_SOURCE = new Map(
  GRENADE_SMOKE_EFFECTS.flatMap((effect) => Object.entries(effect.particles)),
);

/** Все частицы гранат (имена ядра). */
export const GRENADE_SMOKE_PARTICLES = Object.freeze([
  ...PARTICLE_SOURCE.keys(),
]);

/**
 * Заказы клонов помощнику: правило игры под своим именем, частицы рисуют копии
 * листов. `present` — какие листы-копии собрались (лист, которого в ядре игрока
 * нет, не подменяется: его частица и в игре его не рисует); `donors` — какие
 * правила есть в ядре игрока (редукс мог вырезать правило: его клона нет).
 */
export function grenadeSmokeClones({
  present = GRENADE_SMOKE_SOURCES,
  donors = null,
} = {}) {
  const have = new Set([...present].map((name) => String(name).toLowerCase()));
  const known = donors
    ? new Set([...donors].map((name) => String(name).toLowerCase()))
    : null;
  /* Правило без единой копии ничем не отличалось бы от штатного: клона у него нет. */
  return GRENADE_SMOKE_EFFECTS.filter(
    (effect) => !known || known.has(effect.stock),
  )
    .map((effect) => ({
      effect: effect.clone,
      replaces: effect.stock,
      layers: [
        {
          donorEffect: effect.stock,
          textures: effect.textures
            .filter((source) => have.has(source))
            .map((source) => ({
              texture: GRENADE_SMOKE_COPIES[source],
              donorTexture: source,
            })),
        },
      ],
    }))
    .filter((clone) => clone.layers[0].textures.length > 0);
}

/**
 * Выгрузка правил ядра (как её отдаёт помощник), в которой частицы гранат
 * рисуют копии листов — так, как они встанут в игре: кадр окна красит их
 * настройкой «Дыма от гранат», а не «Дыма». Выгрузки не меняются — частицы
 * гранат подменяются копиями.
 */
export function withGrenadeSmokeCopies(exports) {
  return (exports || []).map((exported) => {
    const particles = exported?.particles;
    if (!particles || !GRENADE_SMOKE_PARTICLES.some((name) => particles[name]))
      return exported;
    const next = { ...particles };
    for (const name of GRENADE_SMOKE_PARTICLES) {
      const particle = particles[name];
      if (!particle) continue;
      const vars = Array.isArray(particle.ShaderVars)
        ? particle.ShaderVars
        : particle.ShaderVars
          ? [particle.ShaderVars]
          : [];
      next[name] = {
        ...particle,
        ShaderVars: vars.map((item) => {
          const source = String(item?.TextureName || "").toLowerCase();
          return String(item?.Type) === "Texture" &&
            GRENADE_SMOKE_COPIES[source]
            ? { ...item, TextureName: GRENADE_SMOKE_COPIES[source] }
            : item;
        }),
      };
    }
    return { ...exported, particles: next };
  });
}
