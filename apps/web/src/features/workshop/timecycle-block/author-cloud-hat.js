/*
 * Какой шапкой показать облака автора (обложка части «Облака», 16.12.2026). Чистые функции, без WebGL.
 *
 * Редукс меняет часть моделей и листов `v_clouds.rpf`, а погода показывает не всякую шапку: набор погоды (`cloudkeyframes.xml`) разрешает одни и
 * запрещает другие. Обложка берёт шапку, которую погода автора разрешает и в которой есть его модель или лист, — иначе на ней были бы облака игры.
 *
 * Погод у автора много, и облачность у них разная: первая попавшаяся давала почти пустое небо (TEIKO: два облака в кадре, а в его ролике ими закрыто
 * больше половины). Поэтому меряются все дневные погоды без осадков, и берётся та, где облака в кадре видно лучше всего.
 */

import { groundCloudLayers } from "@modovik/timecycle";
import { sheetsForLayers } from "../../../components/desktop/workshop/sky/cloud-hat-data.js";

const lower = (value) => String(value || "").toLowerCase();

/** Доля неба под облаками, к которой стремится обложка облаков: видно и облака, и небо за ними. */
export const AUTHOR_CLOUD_SHARE = 0.5;

/** Погоды обложки облаков: день без осадков, тумана и сплошной серости. Порядок — при равной облачности главнее первая. */
export const AUTHOR_CLOUD_WEATHERS = Object.freeze(["EXTRASUNNY", "CLEAR", "CLOUDS", "NEUTRAL", "CLEARING"]);

/** Шапки погоды (`part.cloudPick.choices`), в которых видна работа автора: `hats.changed` — имена его моделей и листов. */
export function authorCloudHats(part, hats) {
  const drawables = new Set((hats?.changed?.drawables || []).map(lower));
  const sheets = new Set((hats?.changed?.sheets || []).map(lower));
  return (part?.cloudPick?.choices || []).filter((frag) => {
    const files = groundCloudLayers(frag).map((layer) => layer.file);
    return files.some((file) => drawables.has(lower(file))) || sheetsForLayers(hats, files).some((sheet) => sheets.has(lower(sheet)));
  });
}

/**
 * Небо и шапки, из которых выбирает обложка облаков: погода кадра и дневные погоды (`AUTHOR_CLOUD_WEATHERS`), чей набор показывает работу автора.
 * Ни одна из них не показывает — первая другая погода, где она видна (порядок — `weather.xml`). `partFor(погода)` собирает небо другой погоды;
 * не собралась — погода пропускается. Не видна нигде — пустой список.
 * @returns {{ part: object, choices: object[] }[]}
 */
export function authorCloudSkies(part, hats, partFor) {
  const known = Object.keys(part?.cloudBases?.parsed?.settings || {}).filter((weather) => weather !== part.weather);
  const candidate = (weather) => {
    let sky = part;
    if (weather) {
      try {
        sky = partFor(weather);
      } catch {
        return null;
      }
    }
    const choices = authorCloudHats(sky, hats);
    return choices.length ? { part: sky, choices } : null;
  };
  const fair = [null, ...AUTHOR_CLOUD_WEATHERS.filter((weather) => known.includes(weather))].map(candidate).filter(Boolean);
  if (fair.length) return fair;
  for (const weather of known.filter((name) => !AUTHOR_CLOUD_WEATHERS.includes(name))) {
    const found = candidate(weather);
    if (found) return [found];
  }
  return [];
}

/** Положений шапки на полный оборот вокруг купола: через 15°. */
export const AUTHOR_CLOUD_TURNS = 24;

/**
 * Моменты, в которые мерить шапку `frag`, секунды: игра медленно вращает её вокруг вертикали (`mAngularVelocity.z` × доля слоя), и на одно и то же место
 * неба облака приходят не всегда. У TEIKO изменена одна шапка, и в нулевой момент она закрывала 13 % кадра в любой погоде. Город и камера кадра при этом
 * стоят, меняется только положение облаков. Шапка не вращается — один нулевой момент.
 */
export function cloudTurnTimes(frag, turns = AUTHOR_CLOUD_TURNS) {
  const shares = groundCloudLayers(frag).map((layer) => Math.abs(Number(layer.rotationScale) || 0));
  const speed = Math.abs(Number(frag?.angularVelocity?.z) || 0) * Math.max(0, ...shares);
  if (!(speed > 0)) return [0];
  return Array.from({ length: turns }, (_, at) => (at * 2 * Math.PI) / (turns * speed));
}

/** Из замеренных `[{ cover, … }]` — та запись, чья доля неба ближе всего к `AUTHOR_CLOUD_SHARE`, при равенстве первая; незамеренные не берутся. Нет ни одной — `null`. */
export function clearestClouds(measured) {
  const far = (item) => Math.abs(item.cover - AUTHOR_CLOUD_SHARE);
  const known = (measured || []).filter((item) => Number.isFinite(item?.cover));
  return known.reduce((best, item) => (!best || far(item) < far(best) ? item : best), null);
}
