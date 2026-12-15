import { useEffect, useMemo, useRef, useState } from "react";
import { ORDINARY_RETICLE_DEFAULTS, RETICLE_STAGE } from "@modovik/reticle-contract";
import { ReticleArt, reticleReach } from "../../../components/desktop/workshop/reticle/ReticleArt.jsx";
import { useTr } from "../../../locales/ui.js";
import { ORDINARY_STATE_PROPS } from "../part-covers/reticle-loop-clip.js";
import { createLoopPlayer } from "../../live-loop/loop-player.js";
import { loopSource } from "../../live-loop/loop-source.js";
import { openReticleLoops, reticleStateOfFrame } from "../../live-loop/hud-loop.js";
import { LOUPE, BACKDROP_MAX_ZOOM, backdropZoom, configExtent, feedFilm, loupeMagnification, openGfxReticle, paintGameFrame } from "./reticle-game-paint.js";
import { backingScale, backingSize, screenRatio, watchShownWidth } from "./shown-scale.js";

/* Кадр, лупа и увеличения — `reticle-game-paint.js` (общий код слайда и печи); имена прежние. */
export { LOUPE, BACKDROP_MAX_ZOOM, backdropZoom, configExtent, loupeMagnification };

/*
 * Слайд прицела на кадре игры (14.12.2026, владелец прислал ролик со слайда прицела HyperKry Archive: чёрное поле, прицел — точка, служебный текст и пять
 * кнопок; лид 1 выбрал вариант «лупа в углу»).
 *
 * Под прицелом — настоящая запись стрельбы от третьего лица (`aim` набора петель, `docs/fx-loops.md`, без HUD игры) во весь слайд. Поверх — прицел автора
 * в размере игры: сцена 1280 × 720 растянута на кадр 16:9, как игра растягивает фильм прицела на экран.
 *   • Есть `hud_reticle.gfx` мода (`data.gfx`) и он исполняется — его исполняет проигрыватель `@modovik/gfx/player` (оружие — винтовка, как в записи):
 *     «на цели», когда центр экрана на человеке (`f.aim.onPed`), выстрел и попадание — по выстрелам записи (`f.shotsNow`).
 *   • Нет файла или не исполнился — прицел из настроек части тем же `ReticleArt`, что в редакторе, векторно (`reticleStateOfFrame`).
 * Кнопок нет.
 *
 * Лупа в правом нижнем углу (30 % ширины кадра, 4:3): середина кадра и прицел крупнее. Прицел векторный и в лупе остаётся чётким: он крупнее в `N` раз —
 * с ростом на цели треть высоты лупы, ×2…×12 (подпись «×N» — про прицел). Кадр под ним — запись 1920 точек, и мельче её точки не станут: фон в лупе крупнее
 * не больше чем в ×3 и не больше, чем точка записи на два пикселя экрана (лид 1: «на ×5 фон под лупой — каша»).
 *
 * Записей нет (набор не выложен) — `onMissing()`: вид уходит на прежний. Пропы: `data` — `{ config, gfx }` (`preview-source.js`); `source`,
 * `createPlayer`, `createMovie` — тестам.
 */

/** viewBox SVG прицела для окна формы `aspect` (ширина / высота), показывающего 1/`zoom` высоты экрана игры вокруг середины. */
export function reticleViewBox(aspect, zoom = 1) {
  const height = (RETICLE_STAGE.height / zoom) * Math.max(1, RETICLE_STAGE.width / RETICLE_STAGE.height / aspect);
  const width = height * aspect;
  return `${-width / 2} ${-height / 2} ${width} ${height}`;
}

/* Приближение viewBox лупы при увеличении `magnification` против кадра. */
const loupeZoom = (magnification) => magnification / LOUPE.share;

function ReticleSvg({ config, state, aspect, zoom = 1 }) {
  return (
    <svg className="pv-reticle-game-art" viewBox={reticleViewBox(aspect, zoom)} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <ReticleArt kind="ordinary" config={config} {...ORDINARY_STATE_PROPS[state]} />
    </svg>
  );
}

/** Холст в размер себя на экране × плотность (форма — по своей рамке). */
function useShownCanvas(onResize) {
  const ref = useRef(null);
  const resized = useRef(onResize);
  resized.current = onResize;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    return watchShownWidth(canvas, (width) => {
      const box = canvas.getBoundingClientRect?.() || { width, height: 0 };
      const aspect = box.height > 0 ? box.width / box.height : 16 / 9;
      const scale = backingScale(width, screenRatio(), 640, { min: 0.25 });
      const size = backingSize({ width: 640, height: 640 / aspect }, scale);
      if (canvas.width !== size.width || canvas.height !== size.height) {
        canvas.width = size.width;
        canvas.height = size.height;
        resized.current?.();
      }
    });
  }, []);
  return ref;
}

export default function ReticleGameView({ data, onReady = null, onMissing = null, source = null, createPlayer = createLoopPlayer, createMovie = null }) {
  useTr();
  const config = useMemo(() => ({ ...ORDINARY_RETICLE_DEFAULTS, ...(data?.config || {}) }), [data?.config]);
  const reach = useMemo(() => reticleReach("ordinary", config), [config]);
  const [state, setState] = useState("plain");
  const [loop, setLoop] = useState(undefined);
  /* `undefined` — фильм ещё открывается, `null` — рисуем прицел из настроек. */
  const [film, setFilm] = useState(data?.gfx ? undefined : null);
  const last = useRef(null);
  const redraw = useRef(() => {});
  const frameRef = useShownCanvas(() => redraw.current());
  const loupeRef = useShownCanvas(() => redraw.current());
  const handlers = useRef({ onReady, onMissing });
  handlers.current = { onReady, onMissing };
  const magnification = loupeMagnification(film?.extent || configExtent(reach));

  useEffect(() => {
    let alive = true;
    if (!data?.gfx) return setFilm(null);
    setFilm(undefined);
    openGfxReticle(data.gfx, createMovie).then((opened) => alive && setFilm(opened));
    return () => {
      alive = false;
    };
  }, [data?.gfx, createMovie]);

  useEffect(() => {
    let alive = true;
    let opened = null;
    openReticleLoops(source || loopSource(), ["ordinary"])
      .then((loops) => {
        opened = loops?.ordinary || null;
        if (!alive) return opened?.plates?.cancel?.();
        setLoop(opened);
        if (!opened) handlers.current.onMissing?.();
      })
      .catch(() => alive && (setLoop(null), handlers.current.onMissing?.()));
    return () => {
      alive = false;
      opened?.plates?.cancel?.();
    };
  }, [source]);

  useEffect(() => {
    const host = frameRef.current;
    if (!loop || !host || film === undefined) return undefined;
    let alive = true;
    let shown = false;
    const paint = (f) => paintGameFrame({ f, frame: frameRef.current, loupe: loupeRef.current, film, magnification });
    redraw.current = () => last.current && paint(last.current);
    const player = createPlayer({ host, loop, size: "full", renderer: {} });
    player.addLayer({
      id: "reticle-game",
      needsDepth: false,
      draw: (_gl, f) => {
        if (!alive || !f?.color) return;
        last.current = f;
        feedFilm(film, f);
        paint(f);
        const now = reticleStateOfFrame(f).state;
        setState((held) => (held === now ? held : now));
        if (!shown) {
          shown = true;
          handlers.current.onReady?.();
        }
      },
    });
    player.ready.then(() => alive && player.play()).catch(() => {});
    return () => {
      alive = false;
      redraw.current = () => {};
      player.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loop, createPlayer, film, magnification]);

  return (
    <div className="pv-reticle-game" data-reticle-game={film ? "gfx" : "config"} data-state={state}>
      <div className="pv-reticle-game-frame">
        <canvas ref={frameRef} aria-hidden="true" />
        {film === null ? <ReticleSvg config={config} state={state} aspect={16 / 9} /> : null}
        <div className="pv-reticle-game-loupe">
          <canvas ref={loupeRef} aria-hidden="true" />
          {film === null ? <ReticleSvg config={config} state={state} aspect={LOUPE.aspect} zoom={loupeZoom(magnification)} /> : null}
          <span className="pv-reticle-game-zoom">×{magnification}</span>
        </div>
      </div>
    </div>
  );
}
