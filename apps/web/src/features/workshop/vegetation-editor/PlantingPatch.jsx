/*
 * Кадр «Засаженность вживую» — участок настоящей карты, на котором ползунок «Сколько сажать» сразу показывает, что встанет
 * в игре (задача 14.12.2026, слово владельца: «крутишь ползунок и видишь, как местность реально зарастает»).
 *
 * Земля, дороги и дома участка — сетка сущностей карт игры (`patches/<район>.bin`, как у рощ «В разнобой»); деревья Rockstar
 * на своих местах, новые — на тех местах, куда их поставит установка при этой работе: места плана посадки (`planting.json`)
 * и рощи «Лесов гуще» (`prepare-vegetation-patches.mjs` считает их тем же `plantTrees`, что установщик). Модели — настоящие
 * модели игры (`patches/models.bin`, три уровня детализации), листы — листы игры игрока; без игры — земля и модели средним
 * цветом, и подпись кадра говорит это прямо.
 *
 * Ползунок не пересобирает кадр: новые деревья — те же экземпляры одной сетки на модель, а он лишь переставляет маску видимости
 * (`patchVisible`), кадр рисуется одной отрисовкой. Пересобирается кадр, только когда меняется смесь видов «Деревьев» (порода
 * новых и заменённых деревьев) — под «Обновляю…». Рисуется по требованию, кадр вне экрана стоит; уход освобождает видеокарту.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PATCH_FADE,
  parsePatchData,
  patchAdded,
  patchInstances,
  patchVisible,
  vegetationPatchModels,
  vegetationPatchReady,
} from "@modovik/climb-contract/recolor/vegetation-patches";
import {
  normalizeVegetationProject,
  vegetationProjectSignature,
} from "@modovik/climb-contract/recolor/vegetation";
import ModelStage from "../model-stage/ModelStage.jsx";
import {
  forgetSceneAsset,
  loadSceneAsset,
} from "../model-stage/scene-asset.js";
import { holdSheetBlocks } from "../model-stage/scene-textures.js";
import { createGrove } from "./grove/grove-scene.js";
import {
  denseFactor,
  densifyPatchData,
  viewKey,
  viewOverride,
} from "./patch-preview-flags.js";
import { useTr } from "../../../locales/ui.js";

/* Земля, дороги и дома — фон, а не предмет правки: листы вполовину меньше, видеокарте легче. */
const groundLook = (_index, info) => ({ colour: info.colour, mapSize: 256 });
/* Дальние уровни детализации раньше: кадр смотрит с высоты издалека, а ПК у людей слабые. */
const LOD_BIAS = 0.7;
/* Заранее — средний и дальний уровни; ближний сетка заводится, когда глаз подойдёт к дереву. */
const WARM_LODS = Object.freeze([1, 2]);

/**
 * Листы земли — блоками BCn (в видеопамяти в 4–8 раз меньше RGBA с мипами), пока кадр участка на экране. Выключатель замера:
 * `localStorage["astral.patch.blocks"] = "0"` — прежний путь (картинки), чтобы сравнить память и вид.
 */
function blocksWanted() {
  try {
    return globalThis.localStorage?.getItem("astral.patch.blocks") !== "0";
  } catch {
    return true;
  }
}

/**
 * Рамка кадра участка: поле метров вокруг точки, где гуляет камера, и вид по умолчанию — издалека над землёй (деревья
 * бывают выше сорока метров: пальмы, кедры, эвкалипты).
 */
export function patchFrame(patch) {
  /* Свой вид — только флаг разработки (`patch-preview-flags.js`): в поставке вид участка один. */
  const {
    span = 100,
    yaw,
    pitch,
    zoom,
    height = 6,
  } = {
    ...patch.view,
    ...viewOverride(),
  };
  const low = (patch.ground?.min ?? -4) - 2;
  const top = Math.max(patch.ground?.max ?? 8, height) + 40;
  return {
    bounds: { min: [-span, -span, low], max: [span, span, top] },
    centre: [0, 0, height],
    ground: false,
    view: { yaw, pitch, zoom },
  };
}

/* Что в работе влияет на породу деревьев участка: смесь видов — её отпечаток пересобирает кадр, ползунок — нет. */
const forestKey = (forest) =>
  JSON.stringify([forest.enabled, forest.kinds, forest.areas]);
/* Что в работе красит деревья (цвет, густота, «в разнобой»), без ползунка и смеси: ползунок листов не пересчитывает. */
function lookSignature(project) {
  const fresh = normalizeVegetationProject({});
  return vegetationProjectSignature({
    ...project,
    density: fresh.density,
    forest: fresh.forest,
  });
}

/**
 * Участок района `area`. `onReal(true|false)` — прочитались ли листы игры (подпись кадра); `onState({ added, plants, ready })` —
 * сколько новых деревьев стоит в кадре (подпись ползунка и кадра); `onBusy(true|false)` — кадр собирается («Обновляю…»).
 */
export default function PlantingPatch({
  project,
  area,
  label = "",
  onReal = null,
  onState = null,
  onBusy = null,
  onCamera = null,
}) {
  useTr();
  /* Держатель сжатых листов берётся при первой отрисовке — раньше, чем кадр заведёт видеокарту и попросит листы, — и отпускается при уходе. */
  const blockHold = useRef(null);
  if (!blockHold.current && blocksWanted())
    blockHold.current = holdSheetBlocks();
  useEffect(() => {
    if (!blockHold.current && blocksWanted())
      blockHold.current = holdSheetBlocks();
    return () => {
      blockHold.current?.();
      blockHold.current = null;
    };
  }, []);
  const patch = vegetationPatchReady(area);
  const models = vegetationPatchModels();
  /* Уход с вкладки: модели и земля участка уходят из кэша окна (их память возвращается; повторный вход прочитает файлы заново). */
  const urls = useRef(new Set());
  if (patch?.scene?.url) urls.current.add(patch.scene.url);
  if (models?.url) urls.current.add(models.url);
  useEffect(() => {
    const held = urls.current;
    return () => {
      for (const url of held) forgetSceneAsset(url);
      held.clear();
    };
  }, []);
  const stageRef = useRef(null);
  const [data, setData] = useState(null);
  const [asset, setAsset] = useState(null);
  const [made, setMade] = useState(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const repaint = useCallback(() => stageRef.current?.repaint?.(), []);
  const busyRef = useRef(onBusy);
  busyRef.current = onBusy;
  const stateRef = useRef(onState);
  stateRef.current = onState;
  const edge = useMemo(
    () =>
      patch
        ? {
            shape: "disc",
            centre: [0, 0],
            radius: patch.reach + 4,
            width: PATCH_FADE,
          }
        : true,
    [patch],
  );
  const frame = useCallback(() => patchFrame(patch), [patch]);
  const mixKey = forestKey(project.forest);
  const looks = lookSignature(project);

  /* Файлы участка: модели (на окно, `loadSceneAsset` держит их в кэше) и расстановка (на район). */
  useEffect(() => {
    if (!patch || !models) return undefined;
    let cancelled = false;
    setData(null);
    setAsset(null);
    setMade(null);
    busyRef.current?.(true);
    (async () => {
      const [loaded, plan] = await Promise.all([
        loadSceneAsset(models.url),
        fetch(patch.data.url).then((response) => {
          if (!response.ok)
            throw new Error("расстановка участка не загрузилась");
          return response.json();
        }),
      ]);
      if (cancelled) return;
      setAsset(loaded);
      /* «А если густее» — флаг разработки: в поставке расстановка ровно та, что сажает установщик. */
      setData(densifyPatchData(parsePatchData(plan), denseFactor()));
    })().catch(() => {
      /* Нет моделей или расстановки — остаётся земля участка без деревьев, а «Обновляю…» не висит. */
      if (!cancelled) busyRef.current?.(false);
    });
    return () => {
      cancelled = true;
      busyRef.current?.(false);
    };
    // Файлы — на район, а не на каждый новый объект работы.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patch?.id]);

  /* Всё, что может встать на участке: порода новых и заменённых деревьев — по смеси видов работы. */
  const plan = useMemo(() => {
    if (!data) return null;
    const instances = patchInstances(data, projectRef.current.forest);
    return { ...instances, models: data.models };
    // Смесь видов — отпечатком: ползунок плана не пересобирает.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, mixKey]);

  /* Сетки, листы и маска: на (модели × план). */
  useEffect(() => {
    if (!asset || !plan) return undefined;
    let cancelled = false;
    let instance = null;
    busyRef.current?.(true);
    (async () => {
      instance = createGrove({
        asset,
        plan,
        onChange: repaint,
        onBusy: (busy) => !cancelled && busyRef.current?.(busy),
        lodBias: LOD_BIAS,
        warmLods: WARM_LODS,
      });
      instance.setVisible(patchVisible(plan, projectRef.current.density));
      instance.configure(projectRef.current);
      await instance.prepare();
      if (cancelled) return;
      instance.configure(projectRef.current);
      setMade(instance);
    })().catch(() => {
      if (!cancelled) busyRef.current?.(false);
    });
    return () => {
      cancelled = true;
      busyRef.current?.(false);
      instance?.dispose();
      setMade((was) => (was === instance ? null : was));
    };
  }, [asset, plan, repaint]);

  /* Правка цвета и густоты листвы — листы заново (в потоке); ползунок и смесь сюда не приходят. */
  useEffect(() => {
    if (!made) return;
    made.configure(projectRef.current);
    repaint();
    // Работа читается по смыслу (`looks`), а не по новому объекту.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made, looks]);

  /* Ползунок и части засаженности: только маска видимости, кадр — одной отрисовкой. */
  const { density } = project;
  const densityKey = JSON.stringify([
    density.value,
    density.areas,
    density.roads,
    density.medians,
    density.forests,
  ]);
  useEffect(() => {
    if (!made || !plan) return;
    const mask = patchVisible(plan, projectRef.current.density);
    made.setVisible(mask);
    stateRef.current?.({
      ready: true,
      added: patchAdded(plan, mask),
      plants: plan.count,
    });
    // Маска зависит от засаженности (`densityKey`), а не от нового объекта работы.
  }, [made, plan, densityKey]);

  useEffect(() => {
    if (made) onReal?.(made.real);
  }, [made, onReal]);

  useEffect(() => {
    if (!made) stateRef.current?.({ ready: false, added: 0, plants: 0 });
  }, [made]);

  const objects = useMemo(
    () =>
      made ? [{ object: made.object, beforeDraw: made.beforeDraw }] : null,
    [made],
  );
  if (!patch) return null;
  return (
    <ModelStage
      loadKit="nature"
      ref={stageRef}
      scene={patch.scene.url}
      look={groundLook}
      frame={frame}
      frameKey={`patch-${patch.id}${viewKey()}`}
      /* Кусок карты с деревьями — круг: внутри всё целое, за ним чёрная пустота с мягким краем. */
      edgeFade={edge}
      objects={objects}
      shadows={false}
      onCamera={onCamera}
      label={label}
    />
  );
}
