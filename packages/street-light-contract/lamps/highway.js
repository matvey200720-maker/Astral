/*
 * Фонари вдоль трасс (ТЗ 12.12.2026, слово владельца: «чтобы люди по галочке включали, чтобы добавлялись вообще ко
 * всем трассам за городом… и внедорожные дороги… как в растительности»).
 *
 * Раздел работы `highway`: два выключателя и несколько настроек. Сами места столбов — не в работе, а в плане
 * `resources/highway-lights/plan.json` (его считает `scripts/prepare-highway-lights.mjs` по дорогам игры: узлы машин
 * `nodes*.ynd`, земля по столкновениям карты); работа говорит только, какие места занять.
 *
 *  • `roads` — «Трассы за городом»: шоссе и загородные дороги с асфальтом. Города и посёлки, где фонари уже стоят у
 *    Rockstar, в плане не участвуют;
 *  • `tracks` — «Грунтовые и внедорожные дороги»: узлы дорог «бездорожье» (по ним ездят на больших колёсах).
 *    Отдельная ступень: включается без трасс и наоборот;
 *  • `density` — доля мест плана, которые заняты (10…100 %): ступень каждого места задана в плане по хешу (ван дер
 *    Корпут по номеру вдоль дороги), на 50 % встаёт ровно каждый второй, на 100 % — все; ряд всегда ровный;
 *  • `sides` — на какой стороне: по очереди (слева, справа, слева…), с обеих сторон сразу или только справа по ходу;
 *  • `pole` — вид столба из моделей игры (`prop_streetlight_*`, `HIGHWAY_POLES`): те же модели, что правит «Столб»,
 *    поэтому краска, украшения и свет всех фонарей ложатся и на них; свой столб вдоль трасс — только выбор вида;
 *  • `reach` — дальность, с которой столб виден: у Rockstar столбы в карте видны до 100…150 м, у трасс можно дальше,
 *    чтобы цепочка огней просматривалась издалека (дороже по кадру).
 *
 * Чистые функции без Node и DOM: их читают окно, главный процесс и тесты.
 */

const plain = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});

export const HIGHWAY_SCHEMA = 1;

/** Предел плотности: проценты мест плана. Нижний — не ноль: «галочка включена, а столбов нет» — поломка. */
export const HIGHWAY_LIMITS = Object.freeze({ density: Object.freeze([10, 100]) });

/** Умолчание плотности (см. `docs/HIGHWAY-LIGHTS.md`, «FPS»): весь план, столбы по очереди с двух сторон — на трассе через 40 м. */
export const HIGHWAY_DEFAULT_DENSITY = 100;

/** Стороны: по очереди, обе сразу, только справа по ходу. */
export const HIGHWAY_SIDES = Object.freeze(["alternate", "both", "right"]);
export const HIGHWAY_DEFAULT_SIDES = "alternate";

/**
 * Дальность видимости столба (метры): `near` — как у штатных (≈ 120), `normal` — дальше, `far` — цепочка просматривается
 * издалека. Число уходит в сущность карты (`lodDist`).
 */
export const HIGHWAY_REACHES = Object.freeze({ near: 120, normal: 200, far: 320 });
export const HIGHWAY_REACH_IDS = Object.freeze(Object.keys(HIGHWAY_REACHES));
export const HIGHWAY_DEFAULT_REACH = "normal";

/**
 * Виды столбов вдоль трасс: id — как у видов «Столба» (`POLE_KINDS`), модели — те, что умеют стоять у дороги одной
 * консолью над проезжей частью с одной лампой (двойных и многоламповых нет: свет и кадры дороже). Модель участка дороги —
 * по хешу номера цепочки (`highwayModelAt`). Лампа на консоли: 01 — 2,2 м, 03 — 2,2 м, 03b/03c — 5 м, бетонные — 0,45 м.
 */
export const HIGHWAY_POLES = Object.freeze({
  city: Object.freeze(["prop_streetlight_01", "prop_streetlight_01b"]),
  road: Object.freeze(["prop_streetlight_03", "prop_streetlight_03b", "prop_streetlight_03c"]),
  concrete: Object.freeze(["prop_streetlight_11a", "prop_streetlight_11b"]),
});
export const HIGHWAY_POLE_IDS = Object.freeze(Object.keys(HIGHWAY_POLES));
export const HIGHWAY_DEFAULT_POLE = "city";

/** Все модели, которые вдоль трасс может поставить любой вид. */
export const HIGHWAY_MODEL_NAMES = Object.freeze([...new Set(Object.values(HIGHWAY_POLES).flat())]);

/**
 * Классы дорог плана: трасса (`highway`, флаг «шоссе» узлов), большая и малая загородные дороги, грунтовка
 * (`track`, флаг «бездорожье»). Выключатель `roads` занимает три первых, `tracks` — последний.
 */
export const HIGHWAY_CLASSES = Object.freeze(["highway", "major", "minor", "track"]);
export const HIGHWAY_CLASSES_BY_SWITCH = Object.freeze({ roads: Object.freeze(["highway", "major", "minor"]), tracks: Object.freeze(["track"]) });

export function createHighwaySection() {
  return {
    roads: false,
    tracks: false,
    density: HIGHWAY_DEFAULT_DENSITY,
    sides: HIGHWAY_DEFAULT_SIDES,
    pole: HIGHWAY_DEFAULT_POLE,
    reach: HIGHWAY_DEFAULT_REACH,
  };
}

/** Раздел в порядке: пределы, известные виды. Код из более новой версии открывается тем, что эта понимает. */
export function normalizeHighwaySection(input) {
  const source = plain(input);
  const base = createHighwaySection();
  const density = Number(source.density);
  return {
    roads: source.roads === true,
    tracks: source.tracks === true,
    density: Number.isFinite(density)
      ? Math.round(Math.min(HIGHWAY_LIMITS.density[1], Math.max(HIGHWAY_LIMITS.density[0], density)))
      : base.density,
    sides: HIGHWAY_SIDES.includes(source.sides) ? source.sides : base.sides,
    pole: HIGHWAY_POLE_IDS.includes(source.pole) ? source.pole : base.pole,
    reach: HIGHWAY_REACH_IDS.includes(source.reach) ? source.reach : base.reach,
  };
}

/** Включён ли хоть один выключатель: работа что-то ставит вдоль дорог. */
export function highwayChanged(input) {
  const section = normalizeHighwaySection(input);
  return section.roads || section.tracks;
}

/** Классы дорог плана, которые работа занимает. */
export function highwayClasses(input) {
  const section = normalizeHighwaySection(input);
  return [...(section.roads ? HIGHWAY_CLASSES_BY_SWITCH.roads : []), ...(section.tracks ? HIGHWAY_CLASSES_BY_SWITCH.tracks : [])];
}

/** Дальность столба в метрах. */
export const highwayReachMetres = (input) => HIGHWAY_REACHES[normalizeHighwaySection(input).reach];

/** Хеш места → число 0…1 (смешивание Мёрфи): одно место — один ответ в кадре, пересборке и игре. */
export function highwayShare(a, b, salt = 0) {
  let h = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Модель столба участка дороги: вид работы и номер цепочки плана. Один участок — одна модель (ряд ровный, как у
 * Rockstar: вдоль дороги столбы одной серии), соседние участки могут отличаться.
 */
export function highwayModelAt(input, chain) {
  const { pole } = normalizeHighwaySection(input);
  const models = HIGHWAY_POLES[pole];
  return models[Math.min(models.length - 1, Math.floor(highwayShare(chain, 0x51, 0x1f01) * models.length))];
}

/**
 * Какие места плана занять при работе. `rows` — места плана `{ chain, k, cls, side, tier }`, отсортированные по цепочке
 * и номеру станции `k` (сторона 0 — слева по ходу цепочки, 1 — справа; `tier` — ступень станции 1…100). Возвращает
 * номера занятых мест в `rows`.
 *
 *  • класс дороги выключен или ступень станции выше плотности — станция не занята;
 *  • «с обеих сторон» — все места занятых станций, «только справа» — правые;
 *  • «по очереди» — на каждой занятой станции один столб, сторона чередуется по порядку занятых станций цепочки (при
 *    50 % плотности остаётся каждая вторая станция, и столбы всё равно идут справа, слева, справа…); если у станции
 *    место только на одной стороне, столб встаёт на ней.
 */
export function highwayChoose(input, rows) {
  const section = normalizeHighwaySection(input);
  const classes = highwayClasses(section);
  const taken = [];
  let rank = 0;
  let chain = null;
  for (let at = 0; at < rows.length; ) {
    let end = at + 1;
    while (end < rows.length && rows[end].chain === rows[at].chain && rows[end].k === rows[at].k) end += 1;
    const head = rows[at];
    if (head.chain !== chain) {
      chain = head.chain;
      rank = 0;
    }
    if (classes.includes(head.cls) && head.tier <= section.density) {
      if (section.sides === "both") {
        for (let k = at; k < end; k += 1) taken.push(k);
      } else if (section.sides === "right") {
        for (let k = at; k < end; k += 1) if (rows[k].side === 1) taken.push(k);
      } else {
        const want = rank % 2 === 0 ? 1 : 0;
        let pick = at;
        for (let k = at; k < end; k += 1) if (rows[k].side === want) pick = k;
        taken.push(pick);
        rank += 1;
      }
    }
    at = end;
  }
  return taken;
}

/**
 * Сколько столбов и огней встанет по счёту плана: `table` — `{ [класс]: { alternate: [10 корзин], both: […], right: […] } }`
 * (десять корзин по ступеням 10 %, число мест в корзине), `lights` — ламп в модели на столб. Корзина занята целиком, когда
 * её верхняя граница не больше плотности; плотность между границами берёт долю корзины.
 */
export function highwayCount(input, table, lights = 1) {
  const section = normalizeHighwaySection(input);
  let poles = 0;
  for (const cls of highwayClasses(section)) {
    const buckets = table?.[cls]?.[section.sides];
    if (!Array.isArray(buckets)) continue;
    for (let at = 0; at < buckets.length; at += 1) {
      const low = at * 10;
      const share = Math.min(1, Math.max(0, (section.density - low) / 10));
      poles += buckets[at] * share;
    }
  }
  poles = Math.round(poles);
  return { poles, lights: poles * lights };
}

/**
 * Шаг плана вдоль дороги по классам (метры): при плотности 100 % на трассе столб стоит на каждой станции плана — через
 * `HIGHWAY_STEP[cls]` метров (по очереди слева и справа, обе стороны сразу — два на станцию). Числа записаны и в плане
 * (`scripts/lib/highway-lights-plan.mjs`): равенство держит тест.
 */
export const HIGHWAY_STEP = Object.freeze({ highway: 40, major: 50, minor: 50, track: 64 });

/** Расстояние между соседними станциями вдоль дороги (метры) при плотности работы: шаг плана ÷ доля плотности. */
export function highwaySpacingMetres(input, cls = "highway") {
  const { density } = normalizeHighwaySection(input);
  return Math.round(((HIGHWAY_STEP[cls] ?? HIGHWAY_STEP.highway) * 100) / density);
}

/** Хеш имени модели, как его считает игра (Jenkins one-at-a-time, строчными): архетип сущности карты. */
export function highwayHash(text) {
  const value = String(text).toLowerCase();
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash + value.charCodeAt(index)) >>> 0;
    hash = (hash + (hash << 10)) >>> 0;
    hash = (hash ^ (hash >>> 6)) >>> 0;
  }
  hash = (hash + (hash << 3)) >>> 0;
  hash = (hash ^ (hash >>> 11)) >>> 0;
  hash = (hash + (hash << 15)) >>> 0;
  return hash >>> 0;
}

/**
 * В какую сторону смотрит консоль модели в её собственной системе (градусы от оси x против часовой). По замеру ламп
 * моделей игры (`scripts/probe-highway-lights.mjs`, 12.12.2026): у столбов 01, 03 и их вариантов лампа на консоли по оси
 * −y (270°), у бетонных 11a/11b — по оси −x (180°). Проверено на 1307 штатных столбах у дорог: с поворотом, обратным
 * записанному (`highwayEntity`), консоль смотрит на дорогу у 1243 (средний косинус 0,95), с «как записан» — у 360 (−0,01).
 */
export const HIGHWAY_ARM_YAW = Object.freeze({ prop_streetlight_11a: 180, prop_streetlight_11b: 180 });
export const HIGHWAY_DEFAULT_ARM_YAW = 270;

/** Флаги сущности, как у штатных столбов (проба: 884 из 1426 — 0x180001, остальные 0x180000), уровень — «сирота HD». */
export const HIGHWAY_ENTITY_FLAGS = 0x00180001;

/**
 * Сущность карты для места плана: `{ archetype, position, rotation, scale, lodDist }`. `row` — место плана (`x`, `y`, `z`
 * в метрах, `facing` — куда должна смотреть консоль, градусы), `model` — имя модели. Игра хранит ОБРАТНЫЙ поворот: для
 * настоящего поворота θ вокруг вертикали запись — (0, 0, −sin θ/2, cos θ/2).
 */
export function highwayEntity(input, row, model) {
  const section = normalizeHighwaySection(input);
  const arm = HIGHWAY_ARM_YAW[model] ?? HIGHWAY_DEFAULT_ARM_YAW;
  const theta = (((row.facing - arm) % 360) * Math.PI) / 180;
  return {
    archetype: highwayHash(model),
    position: [row.x, row.y, Math.round((row.z - 0.03) * 100) / 100],
    rotation: [0, 0, 0 - Math.sin(theta / 2), Math.cos(theta / 2)],
    scale: [1, 1],
    lodDist: HIGHWAY_REACHES[section.reach],
    flags: HIGHWAY_ENTITY_FLAGS,
  };
}
