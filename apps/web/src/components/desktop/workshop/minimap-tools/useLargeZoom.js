import { useEffect, useMemo, useState } from "react";
import { MINIMAP_RADAR, MINIMAP_SCENE } from "@modovik/minimap-contract";
import {
  minimapGameResolution,
  minimapGameScale,
} from "@modovik/minimap-contract/game-pixels";
import useDevicePixelRatio from "./useDevicePixelRatio.js";
import { largeViewZoom } from "./real-size.js";

/*
 * Увеличение «Крупно» против игры (замечание владельца к альфе 154, 10.12.2026): ширина радара в кадре к ширине радара на экране
 * игрока — по тому же расчёту, что строки «В игре на … цифры — N px» (`minimapGameScale`, `GamePixelNotes.jsx`). Разрешение —
 * прочитанное из игры или указанное человеком, иначе 1920 × 1080, как считает и сама игра.
 *
 * `active` — кадр «Крупно» с радаром на весь кадр (не экран игры); `stageKey` — смена кадра, чтобы заново найти узел радара.
 */
export default function useLargeZoom({
  radarRef,
  config,
  screenInfo,
  active,
  stageKey,
}) {
  const ratio = useDevicePixelRatio();
  const [radarWidth, setRadarWidth] = useState(0);
  useEffect(() => {
    const node = radarRef?.current;
    if (!active || !node) return undefined;
    const update = () => setRadarWidth(node.getBoundingClientRect().width);
    update();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [active, radarRef, stageKey]);
  const placement = config?.layout?.map;
  const known = Number(screenInfo?.width) > 0 && Number(screenInfo?.height) > 0;
  const gameRadarWidth = useMemo(() => {
    const scale = minimapGameScale({
      placement,
      resolution: minimapGameResolution({
        width: screenInfo?.width,
        height: screenInfo?.height,
      }),
      aspect: known ? screenInfo?.aspect : undefined,
      inset: screenInfo?.inset,
    });
    return (scale.frame.width * MINIMAP_RADAR.width) / MINIMAP_SCENE.width;
  }, [
    placement,
    known,
    screenInfo?.width,
    screenInfo?.height,
    screenInfo?.aspect,
    screenInfo?.inset,
  ]);
  if (!active) return null;
  return largeViewZoom({ radarWidth, ratio, gameRadarWidth });
}
