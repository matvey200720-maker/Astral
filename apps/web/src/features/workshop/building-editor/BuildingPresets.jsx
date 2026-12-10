/*
 * Готовые виды здания — сеткой в панели «Шаблоны», как готовые заводы.
 *
 * Плитка — настоящее здание в облике вида: снимок той же 3D-сцены, что в
 * кадре, общим невидимым кадром снимков (`scene-snapshot.js`), со сторонами
 * и надписью-плашкой. Отмечена плитка, с которой работа совпадает.
 */

import { memo, useCallback, useMemo } from "react";
import {
  applyBuildingPreset,
  buildingInventory,
  buildingPresets,
  buildingProjectSignature,
  matchingBuildingPreset,
  normalizeBuildingProject,
} from "@modovik/climb-contract/recolor/buildings";
import ChoiceTile from "../../../components/ui/ChoiceTile.jsx";
import PresetShelf from "../../../components/ui/PresetShelf.jsx";
import { finishTextureNow } from "../finish/finish-textures.js";
import SceneThumb from "../model-stage/SceneThumb.jsx";
import { loadSceneAsset } from "../model-stage/scene-asset.js";
import { buildCompositeSheets, buildingPlateObjectsNow, loadSignSheets } from "./building-art.js";
import { BUILDING_COVER_FACADE_ZOOM, BUILDING_COVER_HIDDEN, BUILDING_COVER_SHIFT, buildingCoverFrame, buildingCoverHiddenEntities, buildingCoverParts, buildingFrameLook, buildingShowcaseFrame } from "./building-text.js";
import { tr, useTr } from "../../../locales/ui.js";

/* Рамка снимка — в `building-text.js`: ею снимает и окно-съёмщик обложек. */
export { buildingShowcaseFrame };

/** Здание в облике работы — 3D-снимок настоящих моделей (плитка, обложка). */
export function BuildingArt({ place, project, cover = false }) {
  const normal = useMemo(() => normalizeBuildingProject(place, project), [place, project]);
  const finishes = useMemo(
    () => ({ building: finishTextureNow(normal.building), ...Object.fromEntries(Object.entries(normal.parts).map(([id, part]) => [id, finishTextureNow(part)])) }),
    [normal],
  );
  const look = useCallback((index, info) => buildingFrameLook(normal, place, info, { finishes }), [normal, place, finishes]);
  const objects = useCallback(() => buildingPlateObjectsNow(normal, place), [normal, place]);
  const scene = buildingInventory(place)?.scenes?.[0];
  /* Обложка — как кадр редактора: свой текст надписи и табличек печатается на листы игры (составные листы) и на плашки сторон, листы берутся после разбора сцены. */
  const sceneUrl = scene?.url;
  const prepare = useCallback(async () => {
    const asset = await loadSceneAsset(sceneUrl);
    const [made, sheets] = await Promise.all([buildCompositeSheets({ asset, project: normal, place }), loadSignSheets(asset, place)]);
    const composites = made || new Map();
    return {
      look: (index, info) => buildingFrameLook(normal, place, info, { finishes, composites }),
      objects: () => buildingPlateObjectsNow(normal, place, { sheets, asset }),
      /* Листов игры нет — текст печатать не на чем: кадр не запекается. */
      cache: sheets.size > 0,
      release: () => composites.forEach((texture) => texture.dispose()),
    };
  }, [sceneUrl, normal, place, finishes]);
  if (!scene) return null;
  /* Обложка работы — фасад без земли и окружения (`buildingCoverFrame`); плитка «Готовых видов» — прежний кадр. */
  if (cover) return <SceneThumb scene={scene.url} look={look} lookKey={`${buildingProjectSignature(place, normal)}|facade6-${BUILDING_COVER_FACADE_ZOOM[place] ?? 0.7}-${BUILDING_COVER_SHIFT[place] ?? 0}-${BUILDING_COVER_HIDDEN.join("+")}-${buildingCoverHiddenEntities(place).join(".")}`} frame={buildingCoverFrame(place)} parts={buildingCoverParts} hidden={buildingCoverHiddenEntities(place)} objects={objects} prepare={prepare} />;
  return <SceneThumb scene={scene.url} look={look} lookKey={`${buildingProjectSignature(place, normal)}|close1`} frame={buildingShowcaseFrame(place, { close: true })} objects={objects} />;
}

function BuildingPresets({ place, project, onApply }) {
  useTr();
  const presets = buildingPresets(place);
  const current = matchingBuildingPreset(place, project);
  return (
    <PresetShelf title={tr("Готовые виды")} label={tr("Готовые виды здания")} className="recolor-presets" collapsible={false}>
      {presets.map((preset) => (
        <ChoiceTile
          key={preset.id}
          className="recolor-preset"
          selected={preset.id === current}
          media={<BuildingArt place={place} project={applyBuildingPreset(place, {}, preset.id)} />}
          /* Имя вида — название магазина («METRO», «IKEA»): прописные у него
             свои, а не крик интерфейса. */
          title={<span data-audit-ignore="caps">{preset.label}</span>}
          tooltip={tr(preset.description)}
          onClick={() => onApply(preset)}
        />
      ))}
    </PresetShelf>
  );
}

export default memo(BuildingPresets);
