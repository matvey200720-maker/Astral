/*
 * Константы шейдера облачных шапок — из набора `cloudkeyframes.xml`.
 *
 * Шапку игра рисует шейдерами `clouds_*.sps`; разбор пиксельного шейдера
 * `clouds_animsoft` (PSCloudsVertScatterPiercing_AnimSoft) даёт формулу:
 *
 *   плотность  d_i = 1 − g_i², где g_i — зелёный канал i-го листа;
 *   нормаль    смесь трёх карт с весами d_i · blend_i · combine_i;
 *   заливка    (восток − запад) · (N.x/2 + ½) + запад
 *              + отражённый · sat(−0.8·N.z + 0.2)
 *              + небо · sat(0.5714·N.z + 0.4286);
 *   свет       sat(N·L · wrap.x + wrap.y) · свет · diffuse
 *              + заливка · fill + окружение · ambient;
 *   цвет       цвет облака · свет + (1 − thickness·A) · рассеяние
 *              + пробой · свет · strength;
 *   альфа      A = sat((плотность − сдвиг) · масштаб) · альфа вершины.
 *
 * Здесь — только то, что игра считает на процессоре: как разделы набора
 * ложатся на эти константы. Разбор выводов:
 *
 * `CloudScaleFillColors` — четыре множителя заливки в порядке разделов файла:
 * небо, отражённый, восток, запад. Проверка по ванили: в 06:00 восток 1.15
 * против запада 0.9 (солнце встаёт на востоке), в 18:00 запад 1.5 против
 * востока 1.05 (садится на западе); в полночь заливка только от неба.
 *
 * `CloudScaleDiffuseFillAmbient_WrapAmount` — три множителя света и доля
 * «обёрнутого» освещения w: sat((N·L + w) / (1 + w)), то есть
 * wrap = (1/(1+w), w/(1+w)).
 *
 * `CloudDensityShift_Scale_ScatteringConst_Scale` — сдвиг и масштаб
 * плотности, g рассеяния Хеньи — Гринстейна и его яркость. Вершинный шейдер
 * считает (1 + μ²) / (1 + g² − 2gμ)^1.5, μ = cos угла к солнцу, — это форма
 * Корнетта — Шэнкса, и множитель фазы у неё 3(1 − g²) / (8π(2 + g²)).
 * Константа в файлах положительна (0.8…0.95): вперёд рассеивающие облака
 * светятся каймой, когда смотришь на солнце, — как и в игре.
 */

const channel = (row, index, fallback = 0) => {
  const value = Number(row?.[index]);
  return Number.isFinite(value) ? value : fallback;
};

const rgb = (row, scale = 1) => [
  channel(row, 0) * scale,
  channel(row, 1) * scale,
  channel(row, 2) * scale,
];

/** Множитель фазы Корнетта — Шэнкса для асимметрии g. */
export function cornetteShanksNorm(g) {
  const g2 = g * g;
  return (3 * (1 - g2)) / (8 * Math.PI * (2 + g2));
}

/**
 * Доля белого прямого света облаков из файлов части на обложке: `lightColour = [k, k, k]`, не `CloudLightColor` и не `light_dir_mult`; силу
 * по-прежнему множит `CloudScaleDiffuse` набора в шейдере.
 *
 * Модели света, сверенные с кадрами игры 26–27.11.2026 (ошибка RMS по каналам, светлая и средняя части облаков; штатная CLOUDS / vista / obo):
 * ключ × `light_dir_mult / 50` — 0,158 / 0,143 / 0,081; без прямого света — 0,033 / 0,143 / 0,081; белый k = 0,135 — 0,055 / 0,064 / 0,025.
 * `k` подобран наименьшими квадратами по трём случаям игры (штатная CLOUDS, vista, obo), источника в файлах игры нет. Штатная OVERCAST при
 * нём недобирает (ошибка 0,228 при k = 0,135, потребовалась бы экспозиция выше на 1,4 ступени); у штатной CLEAR облаков на кадрах не было.
 *
 * ЭТО НЕ ЧИСЛО ИЗ ИГРЫ, А ПОДГОНКА ПО КАДРАМ. Кадры игры (стенд сильного ПК, 14:00, камера 2; −1885; 36,95, поле 50, курс 346; 2560×1920):
 * `stock-clouds-take{1,2}-{up20,level}.png`, `stock-overcast-take{1,2}-{up20,level}.png`, `vista-take{1,2,3}-{up20,level}.png`,
 * Отчёт калибровки с таблицами замеров и моделей в открытый репозиторий не входит.
 * Менять число — только новой сверкой с кадрами игры, а не «на глаз».
 */
export const COVER_CLOUD_LIGHT_SHARE = 0.14;

/** Цвет света из входа: тройка конечных чисел, иначе `null` (берётся ключ набора). */
const lightOverride = (value) =>
  Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every((item) => typeof item === "number" && Number.isFinite(item))
    ? value.slice(0, 3)
    : null;

/**
 * Константы света шапки из разделов набора в выбранный час
 * (`sampleCloudSettings`). Отсутствующий раздел даёт нули — шапка без света
 * просто не видна, а не рисуется чужими числами.
 *
 * `lightColour` (необязательный, три числа) заменяет цвет света шапки
 * `CloudLightColor`: прямой свет, рассеяние и пробой идут из него. Без него
 * (редактор неба, облака игры) — ключ набора.
 */
export function cloudHatShading(keys = {}, { lightColour = null } = {}) {
  const override = lightOverride(lightColour);
  const fill = keys.CloudScaleFillColors;
  const [skyScale, bounceScale, eastScale, westScale] = [0, 1, 2, 3].map(
    (index) => channel(fill, index, 1),
  );
  const east = rgb(keys.CloudEastColor, eastScale);
  const west = rgb(keys.CloudWestColor, westScale);
  const density = keys.CloudDensityShift_Scale_ScatteringConst_Scale;
  const g = Math.min(Math.max(channel(density, 2), -0.99), 0.99);
  const piercing = keys.CloudPiercingLightPower_Strength_NormalStrength_Thickness;
  const scales = keys.CloudScaleDiffuseFillAmbient_WrapAmount;
  const wrap = Math.max(channel(scales, 3), 0);
  return {
    cloudColour: rgb(keys.CloudColor),
    lightColour: override || rgb(keys.CloudLightColor),
    ambientColour: rgb(keys.CloudAmbientColor),
    skyColour: rgb(keys.CloudSkyColor, skyScale),
    bounceColour: rgb(keys.CloudBounceColor, bounceScale),
    westColour: west,
    eastMinusWestColour: east.map((value, index) => value - west[index]),
    densityShiftScale: [channel(density, 0), channel(density, 1, 1)],
    scatter: [g, g * g, cornetteShanksNorm(g), channel(density, 3)],
    piercing: [
      channel(piercing, 0, 1),
      channel(piercing, 1),
      channel(piercing, 2),
      channel(piercing, 3),
    ],
    scaleDiffuseFillAmbient: [
      channel(scales, 0),
      channel(scales, 1),
      channel(scales, 2),
    ],
    wrap: [1 / (1 + wrap), wrap / (1 + wrap)],
  };
}

/*
 * Движение слоёв шапки.
 *
 * У шапки в `clouds.xml` три листа: основной и два детальных. Скорость
 * листа — `mUVVelocity` (доля листа в секунду), режим — `mAnimMode`: 0 —
 * лист добавляет плотность, 1 — выедает её (детальный шум съедает края
 * основной формы; у «барашков» вес выедания под двадцать — отсюда рябь).
 * Вес — `mAnimBlendWeights`. Вся шапка поворачивается вокруг вертикали со
 * скоростью `mAngularVelocity.z`, слой — со своей долей `mRotationScale`.
 */
export function cloudHatMotion(frag, layer, seconds = 0) {
  const time = Number.isFinite(seconds) ? seconds : 0;
  const velocity = Array.isArray(frag?.uvVelocity) ? frag.uvVelocity : [];
  const modes = Array.isArray(frag?.animMode) ? frag.animMode : [];
  const blend = frag?.animBlendWeights || { x: 1, y: 0, z: 0 };
  const offsets = [0, 1, 2].map((index) => {
    const [u = 0, v = 0] = velocity[index] || [];
    return [u * time, v * time];
  });
  const sculpting = [0, 1, 2].map((index) => Number(modes[index]) === 1);
  return {
    offsets,
    blend: [blend.x ?? 1, blend.y ?? 0, blend.z ?? 0].map((value) =>
      Number.isFinite(Number(value)) ? Number(value) : 0,
    ),
    combine: sculpting.map((sculpt) => (sculpt ? 0 : 1)),
    sculpt: sculpting.map((sculpt) => (sculpt ? 1 : 0)),
    angle:
      (Number(frag?.angularVelocity?.z) || 0) *
      (Number(layer?.rotationScale) || 0) *
      time,
  };
}

/** Слои, видимые с земли: у остальных порог высоты камеры выше нуля. */
export const groundCloudLayers = (frag) =>
  (frag?.layers || []).filter((layer) => !(Number(layer.heightTrigger) > 0));

/**
 * Шапка, которую игра покажет чаще всех при этом наборе: наибольший вес
 * среди разрешённых битов, при равенстве — первая по порядку. Нужна кадру:
 * в игре шапку тянут жребием, а предпросмотр обязан быть одним и тем же при
 * каждом открытии.
 */
export function likeliestCloudHat(setting, cloudHats) {
  const hats = cloudHats?.hats || [];
  if (!setting || !hats.length) return null;
  let best = null;
  for (const [index, frag] of hats.entries()) {
    if (index >= 31 || !((setting.bits >>> index) & 1)) continue;
    const weight = Number(setting.probability?.[index]);
    const score = Number.isFinite(weight) ? weight : 1;
    if (score <= 0) continue;
    if (!best || score > best.score) best = { frag, score };
  }
  return best?.frag || null;
}

/**
 * Слой-тело шапки: слой, который рисует облака над землёй. Не тело — кольцо горизонта (`horizonring`, дымка у края неба, облаком не считается)
 * и высотные слои (порог высоты камеры `heightTrigger` выше нуля: видны только с самолёта, `groundCloudLayers`).
 */
const isBodyLayer = (layer) =>
  !(Number(layer?.heightTrigger) > 0) && !/horizonring/i.test(String(layer?.file || ""));

/**
 * Шапки, из которых выбирает обложка: разрешённые маской набора, с весом больше нуля и хотя бы одним слоем-телом — `{ frag, weight, bodies,
 * index }` по номеру бита. Шапка без тела (одно кольцо горизонта и высотные слои) не выбирается: кадр с неё — пустое небо при любом наборе.
 */
export function coverCloudHats(setting, cloudHats) {
  const hats = cloudHats?.hats || [];
  if (!setting || !hats.length) return [];
  const pool = [];
  for (const [index, frag] of hats.entries()) {
    if (index >= 31 || !((setting.bits >>> index) & 1)) continue;
    const raw = Number(setting.probability?.[index]);
    const weight = Number.isFinite(raw) ? raw : 1;
    if (weight <= 0) continue;
    const bodies = (frag.layers || []).filter(isBodyLayer).length;
    if (bodies < 1) continue;
    pool.push({ frag, weight, bodies, index });
  }
  return pool;
}

/**
 * Самая редкая шапка обложки: из `choices` (шапки `coverCloudHats` или их `frag`) та, у которой доля неба под облаками `coverOf(frag)`
 * меньше всех; при равенстве — первая по порядку. Доля, которую не измерить (не число), из выбора выпадает; не измерилась ни одна — `null`.
 *
 * Это выбор обложки, а не повтор жребия игры: игра тянет шапку набора по весам при смене погоды, обложка показывает цвета таймцикла и берёт
 * одну и ту же шапку при каждом снимке. Самая редкая — потому что кадры штатной CLEAR из игры (28.11.2026, стенд в Davis, взгляд вверх на 20°)
 * показывают 0–19 % неба под облаками, а самая вероятная шапка набора — 69–73 %.
 */
export function sparsestCloudHat(choices, coverOf) {
  let best = null;
  for (const choice of choices || []) {
    const frag = choice?.frag ?? choice;
    const cover = coverOf(frag);
    if (typeof cover !== "number" || !Number.isFinite(cover)) continue;
    if (!best || cover < best.cover) best = { frag, cover };
  }
  return best?.frag || null;
}

/**
 * «Типичная» шапка набора: среди шапок `coverCloudHats` упорядоченных по числу слоёв-тел (при равенстве — по номеру бита) берётся та, на которой
 * накопленный вес доходит до половины суммы весов. Медиана по числу слоёв — без замера неба: так шапку выбирают кадры, где листы облаков ещё не
 * нарисованы (небо редактора по прочитанной основе, обложка «Облаков»); кадр обложки квартала меряет доли и берёт самую редкую
 * (`sparsestCloudHat`). Нет ни одной такой шапки — то же, что `likeliestCloudHat`.
 */
export function typicalCloudHat(setting, cloudHats) {
  const pool = coverCloudHats(setting, cloudHats);
  if (!pool.length) return likeliestCloudHat(setting, cloudHats);
  const total = pool.reduce((sum, item) => sum + item.weight, 0);
  pool.sort((a, b) => a.bodies - b.bodies || a.index - b.index);
  let sum = 0;
  for (const item of pool) {
    sum += item.weight;
    if (sum * 2 >= total) return item.frag;
  }
  return pool[pool.length - 1].frag;
}
