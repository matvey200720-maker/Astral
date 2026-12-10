import { useEffect, useMemo, useRef, useState } from "react";
import MinimapPreview, { MINIMAP_COVER_DEMO, useMinimapAssetUrls } from "../../../components/desktop/workshop/MinimapPreview.jsx";
import { calculateMinimapRect } from "../../../components/desktop/workshop/minimap-layout.js";
import { useTr } from "../../../locales/ui.js";
import { createLoopPlayer } from "../../live-loop/loop-player.js";
import { loopSource } from "../../live-loop/loop-source.js";
import { openHudLoop } from "../../live-loop/hud-loop.js";
import "../../live-loop/hud-loop.css";

/*
 * Мини-карта автора на кадре игры (владелец, 06.12.2026: «не надо проходку, чтобы мини-мап gfx просто отображался в предпросмотре, как это делает игра»).
 * Фон — один стоящий кадр записи `aim` набора петель (`docs/fx-loops.md`) без HUD игры: петлю с HUD (`hud: true`) и нарисованную петлю песочницы вид за кадр игры
 * не выдаёт (`openHudLoop`). Прогулка `walk` не открывается и не играет. Поверх — та же сцена мини-карты, что в каталоге (`MinimapPreview`: вид полос из `minimap.gfx`
 * автора, радар каталога; анимация вида, если есть, идёт), в прямоугольнике, где её ставит игра на экране 1920 × 1080 (`calculateMinimapRect`, как кадр «Экран» мастерской).
 *
 * Пропы: `data` — `{ config, look }` (`preview-source.js`); `size` — `"full"` | `"card"` (плиты 1920 или 640); `demo`, `still`, `holdFlash` — ход урона окна
 * предпросмотра (`MinimapView`), без них карта в покое; `onReady` — первый кадр записи на холсте;
 * `onFail` — показываемой записи нет или она не открылась (хозяин оставляет прежний вид); `source`, `createPlayer` — тестам. Вид заполняет родителя (`hud-loop.css`).
 */

const SCREEN = Object.freeze({ width: 1920, height: 1080 });
const CANVAS = Object.freeze({ full: Object.freeze({ width: 1280, height: 720 }), card: Object.freeze({ width: 640, height: 360 }) });
/* Фон — стоящий первый кадр записи `aim` без HUD игры (не прогулка `walk`): мини-карта автора лежит на нём, как в игре. */
const BACKDROP_MODE = "aim";
const percent = (value) => `${value * 100}%`;

export default function MinimapLoopView({
  data,
  size = "full",
  demo: givenDemo = null,
  still = false,
  holdFlash = false,
  onReady = null,
  onFail = null,
  source = null,
  createPlayer = createLoopPlayer,
}) {
  useTr();
  const canvasRef = useRef(null);
  const handlersRef = useRef({ onReady, onFail });
  handlersRef.current = { onReady, onFail };
  const [loop, setLoop] = useState(undefined);
  const [shown, setShown] = useState(false);
  const plateSize = size === "card" ? "card" : "full";
  const config = data?.config ?? null;
  const look = data?.look ?? null;

  useEffect(() => {
    let alive = true;
    let opened = null;
    openHudLoop(source || loopSource(), { mode: BACKDROP_MODE, view: "third" })
      .then((found) => {
        opened = found;
        if (!alive) return;
        setLoop(found);
        if (!found) handlersRef.current.onFail?.();
      })
      .catch(() => {
        if (!alive) return;
        setLoop(null);
        handlersRef.current.onFail?.();
      });
    return () => {
      alive = false;
      opened?.plates?.cancel?.();
    };
  }, [source]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!loop || !canvas) return undefined;
    const context = canvas.getContext("2d");
    let alive = true;
    let drawn = false;
    const player = createPlayer({ host: canvas, loop, size: plateSize, renderer: {} });
    player.addLayer({
      id: "backdrop",
      needsDepth: false,
      draw: (_gl, f) => {
        if (!alive || !f.color) return;
        context.drawImage(f.color, 0, 0, canvas.width, canvas.height);
        if (drawn) return;
        drawn = true;
        /* Первый кадр лёг на холст — запись встаёт: фон стоит, как кадр игры. */
        player.pause?.();
        setShown(true);
        handlersRef.current.onReady?.();
      },
    });
    player.ready
      .then(() => alive && player.play())
      .catch(() => alive && handlersRef.current.onFail?.());
    return () => {
      alive = false;
      player.dispose();
    };
  }, [loop, plateSize, createPlayer]);

  /* Где мини-карта стоит на экране 1920 × 1080: так же, как кадр «Экран» мастерской считает её место. */
  const place = useMemo(() => {
    if (!config) return null;
    const rect = calculateMinimapRect({
      ...config,
      targetViewport: { ...config.targetViewport, renderWidth: SCREEN.width, renderHeight: SCREEN.height, aspect: "16:9" },
    });
    return { left: percent(rect.left / SCREEN.width), top: percent(rect.top / SCREEN.height), width: percent(rect.width / SCREEN.width), height: percent(rect.height / SCREEN.height) };
  }, [config]);
  const project = useMemo(() => ({ modules: { minimap: config }, minimapLook: look }), [config, look]);
  const [assetUrls] = useMinimapAssetUrls(project, config);
  const restDemo = useMemo(() => ({ ...MINIMAP_COVER_DEMO, ...(look?.state || {}) }), [look]);
  const demo = givenDemo || restDemo;

  if (!loop || !config) return null;
  const box = CANVAS[plateSize];
  return (
    <div className="pv-minimap-live hud-loop is-game" data-minimap-loop={shown ? "game" : "loading"}>
      <div className="hud-loop-frame">
        <canvas ref={canvasRef} width={box.width} height={box.height} aria-hidden="true" />
        {shown && place ? (
          <div className="hud-loop-minimap" style={place}>
            <MinimapPreview config={config} demo={demo} look={look} assetUrls={assetUrls} compact still={still} holdFlash={holdFlash} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
