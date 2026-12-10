/*
 * Проблесковые маячки машин («Настройка автомобиля», 26.11.2026) — договор
 * кадра, установщика и их тестов. Без node: его грузит и окно.
 *
 * КАК ЭТО В ИГРЕ. Маячки — записи `SirenSettings`: у каждой 20 огней
 * (`siren1…siren20` — кости модели машины). Какую запись берёт машина,
 * говорит `sirenSettings` в carvariations. Действующие записи лежат только в
 * update.rpf: базовые 0–13 — `x64/data/carcols.ymt` (PSO), 14–20 —
 * `dlc_patch/<дополнение>/common/data/carcols.meta` (XML), он перекрывает
 * одноимённый файл самого дополнения. Настраивается запись, а не машина: на
 * одной записи стоят, например, полиция, шериф, рейнджеры, FIB и SWAT-фургон.
 * Военных машин с сиренами в данных игры нет.
 *
 * ЧТО МЕНЯЕТ ASTRAL. Только значения, которые здесь названы:
 *   color            — цвет огня (свет на мир и ореол);
 *   intensity        — сила света огня на дорогу, стены и кузов;
 *   corona.intensity — яркость ореола; corona.size — его размер;
 *   lightFalloffMax  — дальность света записи, метры;
 *   sequencerBpm     — темп рисунка вспышек (`sequencer`).
 * Сам рисунок вспышек, вращение прожекторов и прочее — как в игре. Стёкла
 * маячков игра берёт из текстур самой машины: они не меняются.
 */

/* ---------- файлы игры ---------- */

/** Базовые записи (PSO) в update.rpf. */
export const VEHICLE_SIRENS_BASE_ENTRY = "x64/data/carcols.ymt";
/** Записка Astral о штатных значениях изменённых полей — там же, в update.rpf. */
export const VEHICLE_SIRENS_NOTE_ENTRY =
  "common/data/astral_vehicle_sirens.json";
/** Записи дополнения: действующая копия — в `dlc_patch` update.rpf. */
export const vehicleSirensPackEntry = (pack) =>
  `dlc_patch/${String(pack).toLowerCase()}/common/data/carcols.meta`;
/** Дополнения, у которых в игре 26.11.2026 есть свои записи; остальные находятся по папкам dlcpacks. */
export const VEHICLE_SIRENS_PACKS = Object.freeze([
  "mpchristmas2017",
  "mpbattle",
  "mp2023_02",
  "mp2024_01",
  "mp2025_01",
]);

/* ---------- группы машин ---------- */

/*
 * Группы — по данным игры (26.11.2026): записи сверены с `sirenSettings` в
 * carvariations всех дополнений и с vehicles.meta. Правило: у машины записи
 * есть `FLAG_LAW_ENFORCEMENT` или салон `LAYOUT_RIOT*` — полиция; у машин
 * `VC_EMERGENCY` салон `LAYOUT_FIRETRUCK` — пожарные, прочие — скорая и
 * спасатели; `VC_UTILITY`, `VC_VAN`, `VC_SERVICE` — спецтехника. Записи 3 и
 * 12 не берёт ни одна машина игры, но на них ссылаются добавленные машины
 * модов — красно-синие, поэтому в полиции.
 */
export const VEHICLE_SIREN_GROUPS = Object.freeze([
  Object.freeze({
    id: "police",
    label: "Полиция и спецслужбы",
    note: "полиция, шериф, рейнджеры, FIB и SWAT-фургоны",
    entries: Object.freeze([1, 2, 3, 5, 6, 8, 12, 13, 14, 16, 17, 18, 19, 20]),
  }),
  Object.freeze({
    id: "medic",
    label: "Скорая и спасатели",
    note: "скорая помощь и пляжные спасатели",
    entries: Object.freeze([4, 10]),
  }),
  Object.freeze({
    id: "fire",
    label: "Пожарные",
    note: "пожарная машина",
    entries: Object.freeze([7]),
  }),
  Object.freeze({
    id: "utility",
    label: "Эвакуаторы и спецтехника",
    note: "эвакуаторы, фургоны служб, тягач аэропорта и праздничный автобус",
    entries: Object.freeze([9, 15]),
  }),
]);

/* «0_unused» — машины без маячков; «foglights» (11) — белые противотуманные, не маячки, и ни одна машина игры их не берёт. */
export const VEHICLE_SIREN_UNTOUCHED = Object.freeze([0, 11]);

const GROUP_OF_ID = new Map(
  VEHICLE_SIREN_GROUPS.flatMap((group) =>
    group.entries.map((id) => [id, group.id]),
  ),
);

/* ---------- цвета ---------- */

/* Образцы семейств — самые частые цвета этих огней в записях игры. */
export const VEHICLE_SIREN_FAMILIES = Object.freeze([
  Object.freeze({ id: "red", label: "Вместо красных", sample: "#ff0300" }),
  Object.freeze({ id: "blue", label: "Вместо синих", sample: "#000aff" }),
  Object.freeze({ id: "white", label: "Вместо белых", sample: "#ffffff" }),
  Object.freeze({ id: "amber", label: "Вместо оранжевых", sample: "#ff4800" }),
]);

/**
 * Семейство штатного цвета огня (0xAARRGGBB): по тону, а бледные — белые.
 * Прочие тона (зелёный и сиреневый есть только у праздничного автобуса) —
 * `other`: свои цвета их не трогают.
 */
export function vehicleSirenFamily(argb) {
  const value = Number(argb) >>> 0;
  const r = (value >>> 16) & 255;
  const g = (value >>> 8) & 255;
  const b = value & 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === 0) return "other";
  if ((max - min) / max < 0.35) return "white";
  const span = max - min;
  let hue =
    max === r
      ? ((g - b) / span) % 6
      : max === g
        ? (b - r) / span + 2
        : (r - g) / span + 4;
  hue = (hue * 60 + 360) % 360;
  if (hue < 15 || hue >= 340) return "red";
  if (hue < 70) return "amber";
  if (hue >= 185 && hue < 265) return "blue";
  return "other";
}

/** Группа записи; незнакомая (новое дополнение) — по цветам огней; пусто — не трогается. */
export function vehicleSirenGroup(entry) {
  const id = Number(entry?.id);
  if (VEHICLE_SIREN_UNTOUCHED.includes(id)) return "";
  const known = GROUP_OF_ID.get(id);
  if (known) return known;
  const families = new Set(
    (entry?.lights || [])
      .filter(vehicleSirenLights)
      .map((light) => vehicleSirenFamily(light.color)),
  );
  if (!families.size) return "";
  return families.has("amber") && !families.has("red") && !families.has("blue")
    ? "utility"
    : "police";
}

/** Огонь, который в игре что-то показывает: мигает, крутится, светит на мир или горит ореолом. */
export const vehicleSirenLights = (light) =>
  Boolean(light) &&
  (light.flash ||
    light.rotate ||
    light.light ||
    (light.coronaIntensity > 0 && light.coronaSize > 0));

/* ---------- настройки ---------- */

export const VEHICLE_SIREN_COLOUR_MODES = Object.freeze([
  Object.freeze({ id: "game", label: "Как в игре" }),
  Object.freeze({ id: "own", label: "Свои цвета" }),
]);

/** Пределы ползунков: 100 % — значения игры. */
export const VEHICLE_SIREN_LIMITS = Object.freeze({
  power: Object.freeze({
    min: 0,
    max: 300,
    step: 5,
    unit: "%",
    label: "Сила света",
  }),
  range: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Дальность света",
  }),
  glow: Object.freeze({
    min: 0,
    max: 300,
    step: 5,
    unit: "%",
    label: "Яркость ореола",
  }),
  glowSize: Object.freeze({
    min: 0,
    max: 300,
    step: 5,
    unit: "%",
    label: "Размер ореола",
  }),
  speed: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Скорость мигания",
  }),
});

const SIREN_GROUP_DEFAULTS = Object.freeze(
  Object.fromEntries(VEHICLE_SIREN_GROUPS.map((group) => [group.id, true])),
);

export const VEHICLE_SIREN_DEFAULTS = Object.freeze({
  colourMode: "game",
  /* Пусто — семейство остаётся цветом игры. */
  red: "",
  blue: "",
  white: "",
  amber: "",
  power: 100,
  range: 100,
  glow: 100,
  glowSize: 100,
  speed: 100,
  ...SIREN_GROUP_DEFAULTS,
});

const HEX = /^#[0-9a-f]{6}$/i;
const MODES = new Set(VEHICLE_SIREN_COLOUR_MODES.map((item) => item.id));

const bounded = (value, { min, max, step }, fallback) => {
  const number =
    value === "" || value === null || value === undefined
      ? Number.NaN
      : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number / step) * step));
};

/** Настройки маячков в границах договора; чужие поля отбрасываются. */
export function normalizeVehicleSirens(input) {
  const source =
    input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const out = {
    colourMode: MODES.has(source.colourMode)
      ? source.colourMode
      : VEHICLE_SIREN_DEFAULTS.colourMode,
  };
  for (const family of VEHICLE_SIREN_FAMILIES)
    out[family.id] = HEX.test(String(source[family.id] || ""))
      ? String(source[family.id]).toLowerCase()
      : "";
  for (const [name, limits] of Object.entries(VEHICLE_SIREN_LIMITS))
    out[name] = bounded(source[name], limits, 100);
  for (const group of VEHICLE_SIREN_GROUPS)
    out[group.id] =
      typeof source[group.id] === "boolean" ? source[group.id] : true;
  return out;
}

/** Свои цвета включены и хоть один назван. */
const hasOwnColours = (sirens) =>
  sirens.colourMode === "own" &&
  VEHICLE_SIREN_FAMILIES.some((family) => sirens[family.id]);

/** Маячки как в игре: ставить нечего — все ползунки 100 % и свои цвета не названы, или не выбрана ни одна группа. */
export function vehicleSirensAreStock(input) {
  const sirens = normalizeVehicleSirens(input);
  if (!VEHICLE_SIREN_GROUPS.some((group) => sirens[group.id])) return true;
  return (
    !hasOwnColours(sirens) &&
    Object.keys(VEHICLE_SIREN_LIMITS).every((name) => sirens[name] === 100)
  );
}

/** Маячки словами для строки работы; «как в игре» — пустая строка. */
export function describeVehicleSirens(input) {
  const sirens = normalizeVehicleSirens(input);
  if (vehicleSirensAreStock(sirens)) return "";
  const parts = ["маячки"];
  if (hasOwnColours(sirens)) parts.push("свои цвета");
  if (sirens.power !== 100) parts.push(`сила света ${sirens.power} %`);
  if (sirens.range !== 100) parts.push(`дальность света ${sirens.range} %`);
  if (sirens.glow !== 100) parts.push(`яркость ореола ${sirens.glow} %`);
  if (sirens.glowSize !== 100) parts.push(`размер ореола ${sirens.glowSize} %`);
  if (sirens.speed !== 100) parts.push(`скорость ${sirens.speed} %`);
  if (VEHICLE_SIREN_GROUPS.some((group) => !sirens[group.id]))
    parts.push("не все машины");
  return parts.join(" · ");
}

/* ---------- что меняется в записи ---------- */

/** Ключ значения: `запись.огонь.поле`, огонь 0 — поля самой записи. */
export const vehicleSirenKey = (id, light, field) => `${id}.${light}.${field}`;

const scale = (value, percent) =>
  percent === 100 ? value : Math.round(value * percent * 1e4) / 1e6;

/* Поля записи: темп — целое, остальное — числа с шагом игры (шесть знаков, как в carcols.meta). Темп 0 — огни без мигания: ноль остаётся нулём
   (раньше `Math.max(1, …)` превращал его в 1, и неподвижный маячок начинал мигать). */
function entryValue(entry, field, sirens) {
  if (field === "bpm")
    return sirens.speed === 100 || entry.bpm === 0
      ? entry.bpm
      : Math.min(
          1000,
          Math.max(1, Math.round((entry.bpm * sirens.speed) / 100)),
        );
  return scale(entry.falloffMax, sirens.range);
}

function lightValue(light, field, sirens) {
  if (field === "color") {
    if (sirens.colourMode !== "own") return light.color;
    const family = vehicleSirenFamily(light.color);
    const own = sirens[family];
    if (!own) return light.color;
    return (
      (((light.color & 0xff000000) >>> 0) + parseInt(own.slice(1), 16)) >>> 0
    );
  }
  if (field === "intensity") return scale(light.intensity, sirens.power);
  if (field === "coronaIntensity")
    return scale(light.coronaIntensity, sirens.glow);
  return scale(light.coronaSize, sirens.glowSize);
}

export const VEHICLE_SIREN_ENTRY_FIELDS = Object.freeze(["bpm", "falloffMax"]);
export const VEHICLE_SIREN_LIGHT_FIELDS = Object.freeze([
  "color",
  "intensity",
  "coronaIntensity",
  "coronaSize",
]);

/**
 * Запись со значениями работы: та же форма, что прочитана из файла игры, —
 * ею мигает кадр и из неё берёт значения установщик. Запись выключенной
 * группы и нетронутые записи возвращаются как есть.
 */
export function applyVehicleSirens(entry, input) {
  const sirens = normalizeVehicleSirens(input);
  const group = vehicleSirenGroup(entry);
  if (!group || !sirens[group]) return entry;
  const next = { ...entry };
  for (const field of VEHICLE_SIREN_ENTRY_FIELDS)
    if (Number.isFinite(entry[field]))
      next[field] = entryValue(entry, field, sirens);
  next.lights = (entry.lights || []).map((light) => {
    const copy = { ...light };
    for (const field of VEHICLE_SIREN_LIGHT_FIELDS)
      if (Number.isFinite(light[field]))
        copy[field] = lightValue(light, field, sirens);
    return copy;
  });
  return next;
}

/** Значения записей, которые работа меняет: `[{ key, stock, value }]` (только отличающиеся от игры). */
export function vehicleSirenChanges(entries, input) {
  const sirens = normalizeVehicleSirens(input);
  const changes = [];
  if (vehicleSirensAreStock(sirens)) return changes;
  for (const entry of entries || []) {
    const next = applyVehicleSirens(entry, sirens);
    if (next === entry) continue;
    /* Запись с повторным id в одном файле несёт свой `slot` (читатель файла: последняя — под самим id, прежние — `id#номер`): ключи не сливаются. */
    const slot = entry.slot ?? entry.id;
    for (const field of VEHICLE_SIREN_ENTRY_FIELDS)
      if (Number.isFinite(entry[field]) && next[field] !== entry[field])
        changes.push({
          key: vehicleSirenKey(slot, 0, field),
          stock: entry[field],
          value: next[field],
        });
    (entry.lights || []).forEach((light, index) => {
      for (const field of VEHICLE_SIREN_LIGHT_FIELDS)
        if (
          Number.isFinite(light[field]) &&
          next.lights[index][field] !== light[field]
        )
          changes.push({
            key: vehicleSirenKey(slot, index + 1, field),
            stock: light[field],
            value: next.lights[index][field],
          });
    });
  }
  return changes;
}

/* ---------- шаблоны ---------- */

const own = (colours) => ({
  colourMode: "own",
  red: "",
  blue: "",
  white: "",
  amber: "",
  ...colours,
});

/** Готовые цвета: меняют только цвет, ползунки и группы человека остаются. */
export const VEHICLE_SIREN_PRESETS = Object.freeze(
  [
    {
      id: "blue",
      name: "Синие",
      project: own({ red: "#000aff", blue: "#000aff" }),
      marks: ["#000aff"],
    },
    {
      id: "red",
      name: "Красные",
      project: own({ blue: "#ff0300" }),
      marks: ["#ff0300"],
    },
    {
      id: "red-white",
      name: "Красно-белые",
      project: own({ blue: "#ffffff" }),
      marks: ["#ff0300", "#ffffff"],
    },
    {
      id: "blue-white",
      name: "Сине-белые",
      project: own({ red: "#ffffff" }),
      marks: ["#000aff", "#ffffff"],
    },
    {
      id: "amber",
      name: "Жёлтые",
      project: own({ red: "#ffb000", blue: "#ffb000" }),
      marks: ["#ffb000"],
    },
    {
      id: "green",
      name: "Зелёные",
      project: own({ red: "#00e640", blue: "#00e640" }),
      marks: ["#00e640"],
    },
    {
      id: "violet",
      name: "Розово-фиолетовые",
      project: own({ red: "#ff1fb4", blue: "#7a1bff" }),
      marks: ["#ff1fb4", "#7a1bff"],
    },
  ].map((preset) => Object.freeze(preset)),
);
