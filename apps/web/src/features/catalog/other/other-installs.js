/*
 * «Прочее» — что стоит за плиткой (ТЗ владельца 14.12.2026, часть 1: зоны и «Без снега»).
 *
 * Своего хранилища у «Прочего» нет: плитка — ещё один вид того, что уже ставит мастерская. Она читает ту же запись установки
 * (`astral.<набор>.install.v1`), меняет в стоящей работе только своё поле и ставит работу той же задачей очереди, что «Применить»
 * мастерской (`prepareWorkInstall` → `applyWorkshopWork`). Поэтому «поставил тут — видно там» и обратно выходит без синхронизации:
 *
 *   • Запретки и зелёные зоны — один набор «Зоны» (`zones`): плитка правит только свой вид. Нет набора в игре — ставится набор, где
 *     остальные виды прозрачны (не видны), чтобы «Добавить запретки» не принесла зелёные. «Вернуть» делает свой вид прозрачным, а когда
 *     не видно ни одного — снимает набор.
 *   • Зоны каптов и МСЛ-зоны — свой набор у каждой: «Добавить» правит цвет, плотность, свечение стоящей работы; «Вернуть» снимает набор.
 *   • «Без снега» — выключатель снега в стоящем небе (`setSnowMode` таймцикла), остальное небо не трогается. Нет неба в игре — небо
 *     «как в игре» с одной правкой. «Вернуть снег» включает снег обратно, а если в небе больше ничего не осталось — снимает его.
 *
 * Чистые функции — `installedOf`, `addState`, `removeState`: их держит тест правила стакания (`other-installs.test.js`). Договоры наборов
 * грузятся лениво — страница «Прочего» входит без них.
 */

const ZONES_KEY = "astral.zones.install.v1";
const CAPT_KEY = "astral.captzones.install.v1";
const MSL_KEY = "astral.mslzones.install.v1";
const SKY_KEY = "astral.timecycle.install.v1";

const loadZones = () => import("@modovik/climb-contract/recolor/zones");
const loadCapt = () => import("@modovik/climb-contract/recolor/capt-zones");
const loadMsl = () => import("@modovik/climb-contract/recolor/msl-zones");
const loadSky = () => import("@modovik/timecycle");

/* Состояние из записи: строка JSON или объект; нет записи или разбор не вышел — `null`. */
export function stateOfRecord(record) {
  const text = record?.installedState;
  if (!text) return null;
  if (typeof text === "object") return text;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const solid = (colour) => ({ mode: "solid", colour });

/*
 * Ползунки формы в окне — те же поля и пределы, что в мастерской этого набора («Ширина линии», «Высота стенки»).
 * `unit` — как показать число: `metres` (м), `wall` («нет» при нуле, иначе м), `percent` (доля высоты мода).
 */
const shapeRow = (name, label, range, step, unit) => Object.freeze({ name, label, min: range[0], max: range[1], step, unit });
/* Только известные поля формы и только числа: остальное в окне не правится. */
const shapeOf = (pick, rows) =>
  Object.fromEntries(
    (rows || [])
      .map((row) => [row.name, Number(pick?.shape?.[row.name])])
      .filter(([, value]) => Number.isFinite(value)),
  );
const lookColour = (look, fallback) => (look?.mode === "solid" && typeof look.colour === "string" ? look.colour : fallback);

/* Какие поля формы плитка переносит в работу (пределы держит нормализатор набора). */
const ZONE_SHAPE_ROWS = [{ name: "width" }, { name: "height" }];
const CAPT_SHAPE_ROWS = [{ name: "height" }];
const MSL_SHAPE_ROWS = [{ name: "width" }, { name: "height" }];

/* ── Зоны: один вид набора «Зоны» ─────────────────────────────────────────────────────────── */

function zonesKind(kind) {
  return Object.freeze({
    recordKey: ZONES_KEY,
    workKind: "zones",
    slot: "forbidden-zones",
    dialog: "zones",
    /* Вид стоит, когда набор в игре и вид не прозрачный. Вида нет в старой записи — у мода он виден. */
    installedOf(record) {
      const state = stateOfRecord(record);
      if (!state) return false;
      const group = state[kind];
      return !group || !(Number(group.opacity) <= 0);
    },
    /* Что показать в окне: облик вида в стоящем наборе, иначе облик мода. */
    async defaults(record) {
      const c = await loadZones();
      const state = stateOfRecord(record);
      const group = state ? c.normalizeZonesProject(state)[kind] : null;
      const mod = c.ZONES_MOD_LOOKS[kind];
      const visible = group && group.opacity > 0;
      const modWidth = c.ZONES_MOD_SHAPE[kind].width;
      const rows = [
        ...(modWidth === null ? [] : [shapeRow("width", "Ширина линии", c.ZONES_LIMITS.width, 0.01, "metres")]),
        shapeRow("height", "Высота стенки", c.ZONES_LIMITS.height, 0.5, "wall"),
      ];
      return {
        colour: visible ? lookColour(group.look, mod.colour) : mod.colour,
        density: visible ? group.opacity : mod.opacity,
        glow: visible && group.neon ? group.glow : 0,
        glowRange: [0, c.ZONES_LIMITS.glow[1]],
        glowStep: 0.5,
        rows,
        shape: {
          ...(modWidth === null ? {} : { width: group ? group.width : modWidth }),
          height: group ? group.height : 0,
        },
      };
    },
    async addState(record, pick, name = "") {
      const c = await loadZones();
      const state = stateOfRecord(record);
      const base = state
        ? c.normalizeZonesProject(state)
        : /* Набора в игре нет: остальные виды прозрачные, плитка приносит только свой. */
          c.normalizeZonesProject(Object.fromEntries(c.ZONE_KINDS.map((item) => [item, { opacity: 0 }])));
      const glow = Number(pick.glow) || 0;
      const group = {
        ...base[kind],
        ...shapeOf(pick, ZONE_SHAPE_ROWS),
        look: solid(pick.colour),
        perZone: false,
        opacity: pick.density,
        neon: glow > 0,
        ...(glow > 0 ? { glow } : {}),
      };
      return c.serializeZonesProject({ ...base, name: base.name || name, [kind]: group });
    },
    /* Свой вид — прозрачным; не видно ни одного вида — набор снимается (`null`). */
    async removeState(record) {
      const c = await loadZones();
      const state = stateOfRecord(record);
      if (!state) return null;
      const base = c.normalizeZonesProject(state);
      const next = { ...base, [kind]: { ...base[kind], opacity: 0 } };
      if (c.ZONE_KINDS.every((item) => next[item].opacity <= 0)) return null;
      return c.serializeZonesProject(next);
    },
  });
}

/* ── Зоны каптов ─────────────────────────────────────────────────────────────────────────── */

const captZones = Object.freeze({
  recordKey: CAPT_KEY,
  workKind: "captzones",
  slot: "capt-zones",
  dialog: "zones",
  /* «Стандарт» (`enabled: false`) — зон Astral в игре нет. */
  installedOf(record) {
    const state = stateOfRecord(record);
    return Boolean(state) && state.enabled !== false;
  },
  async defaults(record) {
    const c = await loadCapt();
    const state = stateOfRecord(record);
    const project = state ? c.normalizeCaptZonesProject(state) : null;
    const on = project && project.enabled;
    return {
      colour: on ? lookColour(project.look, c.CAPT_ZONES_MOD.colour) : c.CAPT_ZONES_MOD.colour,
      density: on ? project.opacity : c.CAPT_ZONES_MOD.opacity,
      glow: on ? project.glow : c.CAPT_ZONES_MOD.glow,
      glowRange: c.CAPT_ZONES_LIMITS.glow,
      glowStep: 1,
      rows: [shapeRow("height", "Высота стенки", c.CAPT_ZONES_LIMITS.height, 5, "percent")],
      shape: { height: project ? project.height : 100 },
    };
  },
  async addState(record, pick, name = "") {
    const c = await loadCapt();
    const state = stateOfRecord(record);
    const base = state ? c.normalizeCaptZonesProject(state) : c.normalizeCaptZonesProject({});
    return c.serializeCaptZonesProject({
      ...base,
      name: base.name || name,
      enabled: true,
      look: { ...base.look, ...solid(pick.colour) },
      /* Свой цвет у отдельных зон перекрыл бы выбранный: плитка ставит один цвет на все. */
      zones: {},
      opacity: pick.density,
      glow: Number(pick.glow) || 0,
      ...shapeOf(pick, CAPT_SHAPE_ROWS),
    });
  },
  async removeState() {
    return null;
  },
});

/* ── МСЛ-зоны ─────────────────────────────────────────────────────────────────────────────── */

const mslZones = Object.freeze({
  recordKey: MSL_KEY,
  workKind: "mslzones",
  slot: "msl-zones",
  dialog: "zones",
  installedOf(record) {
    return Boolean(stateOfRecord(record));
  },
  async defaults(record) {
    const c = await loadMsl();
    const state = stateOfRecord(record);
    const project = c.normalizeMslZonesProject(state || {});
    return {
      colour: state && project.ownColour ? lookColour(project.look, "#00b205") : "#00b205",
      density: state ? project.opacity : 100,
      glow: null,
      rows: [
        shapeRow("width", "Ширина линии", c.MSL_LIMITS.width, 0.05, "metres"),
        shapeRow("height", "Высота стенки", c.MSL_LIMITS.height, 0.1, "wall"),
      ],
      shape: { width: project.width, height: project.height },
    };
  },
  async addState(record, pick, name = "") {
    const c = await loadMsl();
    const base = c.normalizeMslZonesProject(stateOfRecord(record) || {});
    return c.serializeMslZonesProject({
      ...base,
      name: base.name || name,
      ownColour: true,
      look: { ...base.look, ...solid(pick.colour) },
      opacity: pick.density,
      ...shapeOf(pick, MSL_SHAPE_ROWS),
    });
  },
  async removeState() {
    return null;
  },
});

/* ── «Без снега» ─────────────────────────────────────────────────────────────────────────── */

const SNOWY_ETERNAL = new Set(["XMAS", "SNOWLIGHT", "SNOW", "BLIZZARD", "SNOW_HALLOWEEN"]);

/* Небо «как в игре»: у вида Astral по умолчанию сняты блики объектива — это правка, а плитка приносит только снег. */
async function neutralSky(c) {
  const project = c.createProject();
  return { ...project, look: c.normalizeLook({ ...project.look, weather: { ...project.look.weather, flares: true } }) };
}

async function standingSky(c, record) {
  const state = stateOfRecord(record);
  if (state) {
    try {
      return c.parseProject(state);
    } catch {
      /* Запись не читается — небо «как в игре», как у мастерской с битой работой. */
    }
  }
  return neutralSky(c);
}

const noSnow = Object.freeze({
  recordKey: SKY_KEY,
  workKind: "sky",
  slot: "timecycle",
  dialog: "confirm",
  graphicsGate: true,
  /* Снега нет: снегопад и метель выключены и вечная погода не снежная (`snowMode` = `off`). */
  installedOf(record) {
    const weather = stateOfRecord(record)?.look?.weather;
    if (!weather || SNOWY_ETERNAL.has(weather.eternal)) return false;
    return weather.snow === false && weather.blizzard === false;
  },
  async addState(record, _pick, name = "") {
    const c = await loadSky();
    const project = await standingSky(c, record);
    return c.serializeProject({ ...project, name: project.name || name, look: c.setSnowMode(project.look, "off") });
  },
  async removeState(record) {
    const c = await loadSky();
    if (!stateOfRecord(record)) return null;
    const project = await standingSky(c, record);
    const look = c.setSnowMode(project.look, "game");
    const left = Object.keys(project.weathers || {}).length > 0;
    if (!left && c.lookIsNeutral(look)) return null;
    return c.serializeProject({ ...project, look });
  },
});

/** Плитка → что за ней стоит. Плиток без записи здесь страница пока не показывает: их части впереди. */
export const OTHER_INSTALLS = Object.freeze({
  "forbidden-zones": zonesKind("forbidden"),
  "green-zones": zonesKind("green"),
  "capt-zones": captZones,
  "msl-zones": mslZones,
  snow: noSnow,
});

export const OTHER_RECORD_KEYS = Object.freeze([...new Set(Object.values(OTHER_INSTALLS).map((entry) => entry.recordKey))]);
