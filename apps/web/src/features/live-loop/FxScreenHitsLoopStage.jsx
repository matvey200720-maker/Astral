/*
 * Следы урона на экране на живой петле (`docs/fx-loops.md`, режим `screen-hit`): запись из игры — вид игрока, по которому стреляет пед; каждый выстрел петли (`shots[]`) ставит на экран
 * след автора у края со стороны выстрела, тем же полноэкранным наложением (`paintScreenHitMarks`), что и кадр сцены (`FxScreenHitsFrameStage`): картинка, цвет, размер и время — числа,
 * что уйдут в игру. Стороны идут по кругу (`screenHitAngle`), как в расписании очереди кадра сцены. Петли нет — хозяин держит `fallback`.
 */
import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import { context2d, previewRatio } from "../../components/desktop/workshop/canvas-surface.js";
import { prefetchPtfxBase, usePtfxBase } from "../../components/desktop/workshop/ptfx/ptfx-base-store.js";
import SegmentedControl from "../../components/ui/SegmentedControl.jsx";
import { tr, useTr } from "../../locales/ui.js";
import { SCREEN_HITS_VIEW_OPTIONS } from "../workshop/screen-hits-editor/ScreenHitsStage.jsx";
import { paintScreenHitMarks, screenHitsMaskCanvas } from "../workshop/screen-hits-editor/screen-hits-painter.js";
import { screenHitAngle } from "../workshop/fx-frame/frame-screen-marks.js";
import FxLoopStage from "./FxLoopStage.jsx";

/* Попадание старше этого уже не рисуется: след догорает намного раньше. */
const HIT_LIFE_MS = 8000;
const MAX_FPS = 30;

/**
 * @param {object} props
 * @param {object} props.project — проект следа (`normalizeScreenHitsProject`)
 * @param {HTMLCanvasElement|null} [props.drop] — капля «Как в игре»
 * @param {HTMLCanvasElement|null} [props.picture] — своя картинка следа
 * @param {"third"|"first"} [props.view]
 * @param {(view: string) => void} [props.onView] — переключатель вида («Ракурс кадра») в панели кадра
 * @param {*} [props.modeControl] — выключатель «Кадр игры / Плоский» (кладёт редактор): встаёт в панель кадра
 * @param {object} props.loop — `useFxLoop({ mode: "screen-hit", view })`
 * @param {"card"|"full"} [props.size]
 * @param {boolean} [props.controls]
 * @param {(status: object) => void} [props.onStatus]
 * @param {*} [props.fallback]
 * @param {object} [props.source]
 * @param {() => number} [props.now] — часы (тесты подставляют свои)
 */
function FxScreenHitsLoopStage({ project, drop = null, picture = null, view = "third", onView = null, modeControl = null, loop, size = "full", controls = true, share = false, onStatus = null, fallback = null, source = null, createStage, createPlayer, now = () => performance.now() }) {
  useTr();
  const ptfx = usePtfxBase();
  useEffect(() => {
    prefetchPtfxBase();
  }, []);
  const viewName = view === "first" ? "first" : "third";
  const overlayRef = useRef(null);
  const hits = useRef({ list: [], count: 0 });
  const mask = useMemo(
    () => screenHitsMaskCanvas(project, { drop, picture }),
    // Маска зависит только от картинки следа, а не от цвета и чисел.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.shape, project.count, project.own.asset, project.own.invert, drop, picture],
  );
  const settings = useRef(null);
  settings.current = { project, mask, view: viewName };

  /* Выстрел петли — новое попадание с очередной стороны; круг петли сначала — расписание заново. */
  const onShot = useCallback(
    (_shot, f) => {
      const state = hits.current;
      if (f?.seeked) state.count = 0;
      state.list.push({ at: now(), angle: screenHitAngle(state.count) });
      state.count += 1;
    },
    [now],
  );

  useEffect(() => {
    let alive = true;
    let timer = 0;
    const draw = () => {
      if (!alive) return;
      const canvas = overlayRef.current;
      const context = canvas ? context2d(canvas) : null;
      if (canvas && context) {
        const width = canvas.clientWidth || 960;
        const height = canvas.clientHeight || 540;
        const ratio = previewRatio();
        const w = Math.round(width * ratio);
        const h = Math.round(height * ratio);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const state = hits.current;
        const at = now();
        state.list = state.list.filter((hit) => at - hit.at < HIT_LIFE_MS);
        const current = settings.current;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        paintScreenHitMarks({
          context,
          width,
          height,
          project: current.project,
          mask: current.mask,
          marks: state.list.map((hit) => ({ angle: hit.angle, elapsedMs: at - hit.at })),
          view: current.view,
        });
      }
      timer = window.setTimeout(draw, 1000 / MAX_FPS);
    };
    draw();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [now]);

  return (
    <FxLoopStage
      mode="screen-hit"
      loop={loop}
      base={ptfx.base}
      /* В редакторе — рамка прежнего кадра (`.fx-stage` растягивает её на окно); `.fx-range` растягивает только каркас `.effects-studio`. */
      frameClass={controls ? "fx-stage recolor-stage screen-hits-stage is-studio fx-screen-frame fx-frame" : undefined}
      barExtra={
        <>
          {modeControl}
          {onView ? <SegmentedControl label={tr("Вид в игре")} size="sm" options={SCREEN_HITS_VIEW_OPTIONS.map((item) => ({ ...item, label: tr(item.label) }))} value={viewName} onChange={onView} /> : null}
        </>
      }
      size={size} share={share} controls={controls} onShot={onShot} onStatus={onStatus} fallback={fallback} source={source} createStage={createStage} createPlayer={createPlayer}>
      <canvas ref={overlayRef} className="fx-screen-frame-overlay" role="img" aria-label={tr("Экран с попаданиями: след в облике работы")} data-screen-hits-shape={project.shape} />
    </FxLoopStage>
  );
}

export default memo(FxScreenHitsLoopStage);
