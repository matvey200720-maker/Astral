/*
 * Небо для кадра: вид, положенный на ясный день игрока.
 *
 * Кадр показывает ясный день — ту погоду, которой становится всё, что
 * человек выключил, и на которую вид ложится целиком (`PREVIEW_WEATHER`).
 * Считается тем же кодом, что соберёт файлы для игры (`applyLookToRegion`):
 * кадр и установка не могут разойтись, потому что это одна функция.
 *
 * Прежние точечные правки старых работ ложатся первыми — как и при сборке.
 */

import {
  CLEAR_CLOUD_SETTING,
  PREVIEW_WEATHER,
  SNOW_VIEW_WEATHERS,
  applyLookToRegion,
  applyProject,
  cloudHatShading,
  cloudTemplateFrag,
  coverCloudHats,
  daySwatches,
  findCloudHatType,
  findCloudTemplate,
  findRegion,
  groundCloudLayers,
  likeliestCloudHat,
  lookClearCloudKeys,
  lookCloudKeys,
  lookCloudLighting,
  lookCloudMix,
  lookCloudTemplateSlot,
  parseCloudHats,
  parseCloudKeyframes,
  parseWeatherTypes,
  resolveSkyState,
  sampleCloudSettings,
  typicalCloudHat,
} from "@modovik/timecycle";

export const PREVIEW_REGION = "GLOBAL";

/*
 * Погода кадра — по умолчанию ясный день. Остальные типы приходят из выбора
 * погоды (`sky-weather.js`): свой файл таймцикла и режим, в котором на него
 * ложится вид (`resolveWeatherPlan`), — так же, как это сделает установка.
 */

/** Основа кадра: файл погоды с прежними правками старой работы. */
export function previewDocument(baseDocument, project, weather = PREVIEW_WEATHER) {
  if (!project?.weathers?.[weather]) return baseDocument;
  return applyProject(baseDocument, project, weather).document;
}

/**
 * Правки вида в той форме, которую читает `resolveSkyState`: разреженный
 * проект ровно на одну погоду — на регион GLOBAL, а с `allRegions` на каждый
 * регион файла от его собственных чисел, как их запишет установка
 * (`lookWeatherEdits`): кадру в городе (`urban` у `previewState`) нужен и URBAN.
 */
export function previewProject(document, look, weather = PREVIEW_WEATHER, mode = "look", { allRegions = false } = {}) {
  const main = findRegion(document, PREVIEW_REGION) || document.regions[0];
  const regions = allRegions ? document.regions : [main].filter(Boolean);
  /* «Весь кадр серым» из «ЧБ-мира» — настройка игры, а не вида неба: кадр редактора её не показывает
     (владелец, 19.10.2026: «ЧБ-мир не должен отображаться на предпросмотрах нигде»). */
  const shown = look?.weather?.grayFrame ? { ...look, weather: { ...look.weather, grayFrame: false } } : look;
  /* «Видимость» снегопада и метели зависит от того, чей это файл, — тип называется сборщику так же, как при установке. */
  const context = SNOW_VIEW_WEATHERS.includes(weather) ? { weather } : {};
  const byRegion = Object.fromEntries(regions.map((region) => [region.name, applyLookToRegion(region.values, shown, mode, context)]));
  return {
    schemaVersion: 2,
    name: "preview",
    weathers: { [weather]: main ? byRegion : { [PREVIEW_REGION]: {} } },
  };
}

/**
 * Небо часа. `urban` — сила региона URBAN в месте кадра (`urbanStrength` пакета):
 * 0 — регион GLOBAL, как у неба без места; квартал города — 1, как в игре.
 * Глаз кадра у облачных погод (XMAS, OVERCAST, …) не поправляется здесь таблицей: белый зенит купола в модели
 * кадра не ярче горизонта (`gameFrameLuminance` пакета), и это даёт поправку всем экранам и часам сразу.
 */
export const previewState = (document, project, hour, weather = PREVIEW_WEATHER, { urban = 0 } = {}) =>
  resolveSkyState({
    document,
    project,
    weather,
    region: PREVIEW_REGION,
    hour,
    urban,
  });

/** Цвета ленты суток — тринадцать опорных кадров с одной экспозицией. */
export const previewBand = (document, project, weather = PREVIEW_WEATHER) =>
  daySwatches({
    document,
    project,
    weather,
    region: PREVIEW_REGION,
  }).colours;

/*
 * Облака игрока для кадра: clouds.xml, cloudkeyframes.xml и наборы облаков
 * типов погоды из weather.xml (ясного дня — `clearSetting`, остальных —
 * `settings`). Разбираются один раз на базу; без базы или при битом файле —
 * `null`, и кадр остаётся с облаками купола.
 * `allowEmptyKeyframes` — `cloudkeyframes.xml` без единого набора не битый файл, а «облаков нет» (так автор редукса убирает облака): основы
 * собираются с пустым списком наборов, и шапки у кадра не будет. Просит только обложка части с файлами автора (`block-capture.js`).
 * `gameComments` — комментарии в файлах облаков читаются как у игры (у редуксов на основе NaturalVision слой закрыт `<!----` … `---->`); тоже
 * только для обложки части: редактор читает файлы игрока строго, как их потом правит запись.
 */
export function parseCloudBases(bases, { allowEmptyKeyframes = false, gameComments = false } = {}) {
  try {
    if (!bases?.clouds?.xml || !bases?.cloudKeyframes?.xml) return null;
    const hats = parseCloudHats(bases.clouds.xml, { gameComments });
    const keyframes = parseCloudKeyframes(bases.cloudKeyframes.xml, { allowEmpty: allowEmptyKeyframes, gameComments });
    const weather = bases.weather?.xml ? parseWeatherTypes(bases.weather.xml) : [];
    const clear = weather.find((type) => type.name === PREVIEW_WEATHER);
    const settings = Object.fromEntries(
      weather
        .filter((type) => type.texts?.CloudSettingsName)
        .map((type) => [type.name.toUpperCase(), type.texts.CloudSettingsName]),
    );
    return {
      hats,
      keyframes,
      clearSetting: clear?.texts?.CloudSettingsName || CLEAR_CLOUD_SETTING,
      settings,
    };
  } catch {
    return null;
  }
}

/**
 * Встанет ли готовое небо облаков у этого игрока: есть место (шапка-слот,
 * которую не держит ни один набор) и хоть один слой шаблона в его clouds.xml.
 * Без этого установка оставит облака как в игре — и кадр тоже.
 */
export function cloudTemplateAvailable(parsed, rawTemplate) {
  /* Номер готового шаблона или сам шаблон (свой из проекта). */
  const template = typeof rawTemplate === "string" ? findCloudTemplate(rawTemplate) : rawTemplate;
  return Boolean(
    parsed &&
      template &&
      lookCloudTemplateSlot(parsed.hats, parsed.keyframes) &&
      cloudTemplateFrag(parsed.hats, template),
  );
}

/**
 * Облачная шапка кадра и её свет в этот час: выбор шапки (`previewCloudPick`) и
 * свет выбранной шапки на час (`previewCloudsAt`) вместе. Кадр одного часа
 * зовёт её; сутки по часам — выбор один раз и свет на каждый час.
 */
export function previewClouds(parsed, look, focus, hour, plan = null) {
  return previewCloudsAt(previewCloudPick(parsed, look, focus, plan), hour);
}

/**
 * Свет выбранной шапки в этот час: `pick` — ответ `previewCloudPick`, нет шапки — нет и облаков. `lightColour` — цвет прямого света
 * шапки вместо ключа набора (`COVER_CLOUD_LIGHT_SHARE`); по умолчанию его нет: редактор неба и плитки идут по ключу, замену просит только кадр
 * обложки части с облаками из её файлов.
 */
export function previewCloudsAt(pick, hour, lightColour = null) {
  if (!pick) return null;
  return {
    frag: pick.frag,
    shading: cloudHatShading(sampleCloudSettings({ keys: pick.keys }, hour), { lightColour }),
    layerFiles: pick.layerFiles,
  };
}

/**
 * Выбор облачной шапки кадра и ключей её света — без часа: `{ frag, keys,
 * layerFiles }` или `null`, когда шапки нет. Шапка и ключи от часа не зависят,
 * от часа зависит только их выборка (`previewCloudsAt`), поэтому у суток шапка
 * одна на все часы.
 *
 * «Как в игре» — шапка, которую набор ясного дня показывает чаще всех; свои
 * облака — та, что человек выбрал последней (`focus`), иначе первая из
 * выбранных; готовое небо — шапка шаблона, собранная так же, как её
 * запишет установка (`cloudTemplateFrag`). «Без облаков» — ничего. Свет —
 * ключи набора после вида (`lookCloudKeys`): те же, что уедут в
 * cloudkeyframes.xml.
 *
 * `plan` — погода кадра (`previewWeatherPlan`). Свои облака и вид ложатся
 * только на ясные погоды (`lookWeatherXmlPlan`), остальные носят облака игры:
 * дождь — тучи дождя, снег — снежные, и кадр показывает их же.
 *
 * `plan.hatRule === "cover"` — шапка обложки: в ответе ещё `choices`, шапки набора, из которых кадр обложки квартала берёт самую редкую по
 * замеру (`block-capture.js`, `sparsestCloudHat`); до замера `frag` — типичная (`typicalCloudHat`). Без признака — самая вероятная (редактор,
 * плитки). Свои облака и готовый шаблон выбирает человек — у них `choices` нет.
 */
export function previewCloudPick(parsed, look, focus, plan = null) {
  if (!parsed) return null;
  if (plan && plan.mode === "style") return gameCloudPick(parsed, plan.base, plan.hatRule);
  const clearName = plan && plan.base && plan.base !== PREVIEW_WEATHER
    ? parsed.settings?.[plan.base] || parsed.clearSetting
    : parsed.clearSetting;
  /* Номер — готовый шаблон или свой из проекта: кадр рисует тот же объект, что запишет установка. */
  const template = look?.clouds?.template
    ? findCloudTemplate(look.clouds.template, look.clouds.own)
    : null;
  if (template && cloudTemplateAvailable(parsed, template)) {
    const frag = cloudTemplateFrag(parsed.hats, template);
    const keys = lookClearCloudKeys(look, parsed.keyframes);
    return { frag, keys, layerFiles: groundCloudLayers(frag).map((layer) => layer.file) };
  }
  /* Несколько отмеченных видов — одна шапка со слоями всех (`lookCloudMix`): в кадре они лежат вместе, как в игре.
     Общая шапка не встаёт (нет места, слоёв больше предела) — игра берёт одну из них, и кадр показывает выбранную. */
  const mix = template ? null : lookCloudMix(look, parsed.hats, parsed.keyframes);
  if (mix?.ok) {
    const frag = cloudTemplateFrag(parsed.hats, mix.template);
    if (frag) {
      const keys = lookClearCloudKeys(look, parsed.keyframes);
      return { frag, keys, layerFiles: groundCloudLayers(frag).map((layer) => layer.file), mix: true };
    }
  }
  /* Шаблону у игрока нет места — в игре облака останутся его, и в кадре. */
  const shown = template ? { ...look, clouds: { types: null, template: null, own: look.clouds.own } } : look;
  const types = shown?.clouds?.types ?? null;
  if (Array.isArray(types) && !types.length) return null;
  let frag = null;
  let keys = null;
  let choices = null;
  if (types === null) {
    const setting = parsed.keyframes.settings.get(clearName);
    if (!setting) return null;
    frag = setHat(setting, parsed.hats, plan?.hatRule);
    choices = hatChoices(setting, parsed.hats, plan?.hatRule);
    keys = { ...setting.keys, ...lookCloudKeys(setting, shown) };
  } else {
    /* Свет своих облаков — тот, что уедет в ясный набор: родной набор самого
       тяжёлого из выбранных видов (`lookClearCloudKeys`). */
    const lighting = lookCloudLighting(shown, parsed.keyframes);
    if (!lighting) return null;
    const id = types.includes(focus) ? focus : types[0];
    const name = findCloudHatType(id)?.frag.toLowerCase();
    frag =
      parsed.hats.hats.find((item) => item.name.toLowerCase() === name) || null;
    keys = { ...lighting.keys, ...lookClearCloudKeys(shown, parsed.keyframes) };
  }
  if (!frag) return null;
  return { frag, keys, layerFiles: groundCloudLayers(frag).map((layer) => layer.file), ...(choices ? { choices } : {}) };
}

/**
 * Шапка набора: по умолчанию самая вероятная (редактор, плитки), у обложки (`hatRule: "cover"`) до замера — типичная, медиана по весам
 * (`typicalCloudHat`).
 */
const setHat = (setting, hats, hatRule) =>
  hatRule === "cover" ? typicalCloudHat(setting, hats) : likeliestCloudHat(setting, hats);

/** Шапки, из которых кадр обложки берёт самую редкую (`coverCloudHats`), — только у обложки; у остальных кадров `null`. */
const hatChoices = (setting, hats, hatRule) =>
  hatRule === "cover" ? coverCloudHats(setting, hats).map((item) => item.frag) : null;

/** Выбор облаков типа погоды как в игре: его набор из weather.xml, без правок вида. */
function gameCloudPick(parsed, weather, hatRule = null) {
  const name = parsed.settings?.[weather];
  const setting = name ? parsed.keyframes.settings.get(name) : null;
  const frag = setting ? setHat(setting, parsed.hats, hatRule) : null;
  if (!frag) return null;
  const choices = hatChoices(setting, parsed.hats, hatRule);
  return { frag, keys: setting.keys, layerFiles: groundCloudLayers(frag).map((layer) => layer.file), ...(choices ? { choices } : {}) };
}
