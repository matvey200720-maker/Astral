/*
 * Обложка таймцикла части редукса на настоящем квартале из игры (владелец, 12.11.2026: «не стандартное превью: накладываем таймцикл из редукса и снимаем,
 * как выглядит именно он»).
 *
 * Плитка таймцикла в мастерской — квартал Davis из установленной GTA V под небом и светом работы (`timecycle-block/block-capture.js`). Печь обложек до сих
 * пор рисовала небо части над процедурным городом («коробки»): моста к игре у окна-съёмщика не было. Мост с тех пор появился ради кадра моря
 * (`sea-kit-bridge.js`: небо игрока, облачные шапки, секция карты) — этот же мост отдаёт и квартал, поэтому таймцикл редукса снимается тем же кадром, что
 * плитка мастерской: тот же квартал, та же камера, небо и свет — из файлов автора (`w_*.xml` → проект неба, `importSkyFromMod`).
 *
 * Нет игры или квартал не собрался — возвращается причина; печь тогда рисует прежний кадр неба над нарисованным городом.
 */
import { captureBlockFrame } from "../../workshop/timecycle-block/block-capture.js";
import { coverWeather } from "./cover-weather.js";
import { partSkyInput } from "./part-sky-input.js";
import { SKY_STILLS } from "./sky-clip-plan.js";

export { coverWeather };

/** Час обложки: яркий день — тот же, что у плитки мастерской. */
export const QUARTER_COVER_HOUR = 14;

/**
 * Небо части для кадра: готовый вход (`partSkyInput`) или собранный из прежних полей — сырой проект и тексты файлов облаков. Собранный из полей вход тот же,
 * что дал бы `partSkyInput` (файлы облаков кладутся как есть, без повторного разбора файлов части).
 */
const skyOf = ({ sky, project, cloudSources }) => sky || { ...partSkyInput({ project }), cloudSources: cloudSources || null };

/**
 * Кадр квартала под небом части: `{ url }` (`data:` WebP) или `{ reason }`.
 * `sky` — небо части (`partSkyInput`: проект, погода кадра, файлы облаков части — облака кадра берутся из них, а не из игры). Прежний вид вызова —
 * `project` (сырой) и `cloudSources` (`cloudSourcesOf`) — работает: из них собирается тот же вход.
 * `authorClouds` — номер облаков автора, открытых печью (часть «Облака»): шапки неба — из его архива, погода — та, где видна его работа.
 * @param {{ gameRoot: string, sky?: ReturnType<typeof partSkyInput>, project?: object|null, hour?: number, size: { width: number, height: number }, cloudSources?: { clouds?: string, cloudKeyframes?: string, weather?: string }|null, authorClouds?: string }} input
 */
export async function skyQuarterFrame({ gameRoot, sky: given = null, project = null, hour = QUARTER_COVER_HOUR, size, cloudSources = null, authorClouds = "" }) {
  if (!gameRoot) return { reason: "no-game" };
  const sky = skyOf({ sky: given, project, cloudSources });
  /* Проект части не разобрался — штатное небо игры за небо автора не выдаём: печь нарисует прежний кадр. */
  if (sky.projectInvalid) return { reason: "project" };
  /* Печь: нет архива неба или облаков в папке игры — отказ с именем архива (печь не выпускает кадр без облаков игры), а не квартал с эталонным небом. */
  const frame = await captureBlockFrame({
    gameRoot,
    project: sky.project,
    hour,
    size,
    weather: sky.weather,
    strictSources: true,
    ...(sky.cloudSources ? { cloudSources: sky.cloudSources } : {}),
    ...(sky.skyDome ? { skyDome: sky.skyDome } : {}),
    ...(authorClouds ? { authorClouds } : {}),
  });
  /* Погода кадра идёт наружу: печь пишет её в журнал, и небо обложки сверяют с кадром из игры в той же погоде. Туда же — шапка облаков кадра и её доля
     неба (`chooseCoverCloudHat`), когда её выбирал замер. */
  if (!frame?.url) return { reason: frame?.reason || "unavailable" };
  const hat = typeof frame.cloudHat === "string" ? { cloudHat: frame.cloudHat, cloudHatSky: frame.cloudHatSky, ...(authorClouds && frame.cloudHats ? { cloudHats: frame.cloudHats } : {}) } : {};
  return { url: frame.url, fromGame: frame.fromGame === true, weather: frame.weather || sky.weather, ...hat };
}

const bytesOfDataUrl = async (url) => new Uint8Array(await (await fetch(url)).arrayBuffer());

/**
 * Кадры галереи (утро, день, вечер — `SKY_STILLS`) на том же квартале. Любой несостоявшийся час — весь набор `null`: галерея либо вся с квартала, либо
 * прежняя, смешанной она быть не должна.
 * Не снялся час — `{ reason }` (причина первого сорвавшегося кадра, с именем архива игры, если дело в нём), а не молчаливый `null`: печь не подменяет галерею нарисованным городом.
 * Небо части (`sky`, либо прежние `project` и `cloudSources`) собирается один раз на всю галерею: все кадры — под одним и тем же небом.
 * @returns {Promise<{ id: string, hour: number, caption: string, bytes: Uint8Array }[] | { reason: string }>}
 */
export async function skyQuarterStills({ gameRoot, sky: given = null, project = null, size, cloudSources = null, authorClouds = "", stills = SKY_STILLS }) {
  const sky = skyOf({ sky: given, project, cloudSources });
  const out = [];
  for (const still of stills) {
    const frame = await skyQuarterFrame({ gameRoot, sky, hour: still.hour, size, ...(authorClouds ? { authorClouds } : {}) });
    if (!frame.url) return { reason: frame.reason || "unavailable" };
    out.push({ ...still, bytes: await bytesOfDataUrl(frame.url) });
  }
  return out;
}
