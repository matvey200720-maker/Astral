/*
 * Улица за проёмами интерьера для кадра редактора (прототип 02.12.2026; ТЗ владельца 03.12, п. Д: за дверями настоящий мир, а не чёрная пустота).
 * По умолчанию выключена (замер пробы 9, решение ведущей 04.12: мир вокруг здания при открытии стоил десятки секунд): встаёт, когда в этом окне открыли
 * «Снаружи» — сцена мира тогда уже прочитана. Опыт `street` в `astral.stage.exp` включает её сразу, `street-off` — выключает совсем. Сцену «Снаружи» здания (`useProjectScene` с миром
 * вокруг точки здания) читает главный процесс, окно её разбирает и кладёт в сцену интерьера (`server-interiors-street.js`), а кадр рисует лениво
 * (`orbit-stage.js: cullStreet`). Возвращает `{ reduce, reduceKey }` для `ModelStage` или `null`: улица выключена, у здания нет точки или места помещения,
 * улица ещё едет — кадр интерьера идёт без неё и пересобирается, когда она пришла.
 */

import { useEffect, useMemo, useState } from "react";
import { loadSceneAsset } from "../model-stage/scene-asset.js";
import { stageExperiments } from "../model-stage/stage-exp.js";
import { projectSceneSource } from "../project-interiors-editor/project-interiors-data.js";
import { exteriorWorldKeyOf } from "./server-interiors-exterior.js";
import { STREET_REACH, mergeStreet } from "./server-interiors-street.js";

/** Улица за проёмами: `seen` — в этом окне уже открывали «Снаружи» этого помещения. */
export const streetOn = (seen = false) => {
  const experiments = stageExperiments();
  if (experiments.has("street-off")) return false;
  return Boolean(seen) || experiments.has("street");
};

export function useServerStreet({ project, unitId, interior, scene, outside, seen = false }) {
  const worldPlace = exteriorWorldKeyOf(interior);
  const anchor = interior?.exterior?.anchor || null;
  const place = scene?.place || null;
  const on = streetOn(seen) && !outside && Boolean(worldPlace && anchor && place && unitId);
  const [loaded, setLoaded] = useState({ url: "", asset: null });
  useEffect(() => {
    if (!on) return undefined;
    let alive = true;
    /* Тот же запрос, что у «Снаружи»: окно держит одну ссылку на сцену мира, переключение сторон её не читает заново. */
    projectSceneSource(project, unitId, "", "", "world", "", worldPlace)
      .then((answer) => (answer?.url ? loadSceneAsset(answer.url).then((asset) => ({ url: answer.url, asset })) : { url: "", asset: null }))
      .then((next) => alive && setLoaded(next))
      .catch(() => alive && setLoaded({ url: "", asset: null }));
    return () => {
      alive = false;
    };
  }, [on, project, unitId, worldPlace]);
  const reach = interior?.exterior?.reach || STREET_REACH;
  const ready = on && Boolean(loaded.url && loaded.asset);
  return useMemo(
    () =>
      ready
        ? {
            reduce: (asset) => mergeStreet(asset, loaded.asset, { anchor, place, reach: Math.min(reach, STREET_REACH) }),
            reduceKey: `street:${loaded.url}`,
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, loaded.url, place?.position?.join(), place?.rotation?.join(), anchor?.x, anchor?.y, anchor?.z, reach],
  );
}
