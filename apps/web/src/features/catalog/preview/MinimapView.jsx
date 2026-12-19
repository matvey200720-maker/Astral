import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFrameCrop } from "../../../components/ui/frame-crop.js";
import MinimapPreview, {
  MINIMAP_COVER_DEMO,
  useMinimapAssetUrls,
} from "../../../components/desktop/workshop/MinimapPreview.jsx";
import {
  nextDemoTick,
  restedDemo,
  useDemoDecay,
} from "../../../components/desktop/workshop/minimap-demo.js";
import Button from "../../../components/ui/Button.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import {
  MINIMAP_SCENE_BOUNDS,
  minimapTarget,
  placeScene,
} from "./minimap-fit.js";
import { PREVIEW_ARMOR, PREVIEW_HEALTH } from "./minimap-gfx-scene.js";
import { useArrived } from "./use-arrived.js";

/* Замер картинки (`useFrameCrop`, в потоке) обычно приходит за десятки миллисекунд; не пришёл за это время — карта встаёт по правилу печи. */
const CROP_WAIT_MS = 1500;
/* Зазор между кнопками и картой, css px. */
const CONTROLS_GAP = 8;

/** Размер элемента на экране (ResizeObserver); без него (тесты jsdom) — один замер. */
function useBoxSize() {
  const [node, setNode] = useState(null);
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    if (!node) return undefined;
    const read = () => {
      const box = node.getBoundingClientRect();
      setSize((was) =>
        was && was.width === box.width && was.height === box.height
          ? was
          : { width: box.width, height: box.height },
      );
    };
    read();
    if (typeof ResizeObserver !== "function") return undefined;
    const watch = new ResizeObserver(read);
    watch.observe(node);
    return () => watch.disconnect();
  }, [node]);
  return [setNode, size, node];
}

/**
 * Как картинка стоит в кадре галереи под видом: у карточки мини-карты — по рамке рисунка (`fill`, `WideCard` `fit`), у кадра части в ленте редукса —
 * обрезкой (`cover`, `big-slide.css`), иначе целиком (`contain`). Читается у самой картинки текущего кадра; вне галереи (окно предпросмотра) — `contain`, как `.pv-poster`.
 */
function slidePicture(layer) {
  const picture = layer
    ?.closest?.(".xw-live")
    ?.parentElement?.querySelector(".xw-slide.is-current > .xw-slide-image");
  if (!picture || typeof getComputedStyle !== "function")
    return { fit: "contain", src: "" };
  /* Мерим ту же картинку, что стоит в кадре (`?w=` её ширины), — замер тот же, что у кадра (`useRenderFill`). */
  const src = picture.getAttribute("src") || "";
  if (picture.dataset.fit === "fill") return { fit: "fill", src };
  return {
    fit: getComputedStyle(picture).objectFit === "cover" ? "cover" : "contain",
    src,
  };
}

/**
 * Замер картинки карточки (`src`): `undefined`, пока идёт, но не дольше `CROP_WAIT_MS`; дальше — замер или `null`. Своя копия на каждый адрес (`key`): замер
 * прежнего адреса за новый не выдаётся.
 */
function PosterCrop({ src, onCrop }) {
  const crop = useFrameCrop(src);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (crop !== undefined) return undefined;
    const timer = window.setTimeout(() => setLate(true), CROP_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [crop]);
  const settled = crop === undefined && late ? null : crop;
  useEffect(() => {
    if (settled !== undefined) onCrop({ src, crop: settled });
  }, [settled, src, onCrop]);
  return null;
}

/**
 * Кнопки «Получение урона / Восстановить» стоят в правом верхнем углу кадра (`.pv-inline-controls`). Строкой они ложатся на карту, если сбоку от неё
 * места меньше их ширины (узкое окно, кадр редукса 16 : 9) — тогда столбиком (`data-stack`). Ширина строки помнится с последнего показа строкой.
 */
function useControlsStack(slot, layer, mapRect) {
  const [stack, setStack] = useState(false);
  const rowWidth = useRef(0);
  const { x = 0, y = 0, width = 0 } = mapRect || {};
  const known = Boolean(mapRect);
  useLayoutEffect(() => {
    if (!slot || !layer || !known) return;
    const box = slot.getBoundingClientRect();
    if (!stack) rowWidth.current = box.width;
    const frame = layer.getBoundingClientRect();
    const free = box.right - (frame.left + x + width) - CONTROLS_GAP;
    const above = box.bottom - frame.top <= y;
    const wanted = !above && rowWidth.current > free;
    if (wanted !== stack) setStack(wanted);
  }, [slot, layer, known, x, y, width, stack]);
  return stack;
}

/* Проигрыватель грузится вместе со слайдом, пока читаются файлы части, и берётся уже готовым, без `lazy`/`Suspense`: `Suspense` держит заглушку не меньше 300 мс
   даже для загруженного куска, и первый кадр мини-карты выходил на ~400 мс позже прежнего рисунка (замер 14.12.2026, Electron, CPU ×4). */
let gfxLiveComponent = null;
const gfxLiveReady = import("./MinimapGfxLive.jsx").then(
  (module) => (gfxLiveComponent = module.default),
  () => null,
);

function useGfxLive(wanted) {
  const [component, setComponent] = useState(() => gfxLiveComponent);
  useEffect(() => {
    if (!wanted || component) return undefined;
    let alive = true;
    gfxLiveReady.then((loaded) => {
      if (alive && loaded) setComponent(() => loaded);
    });
    return () => {
      alive = false;
    };
  }, [wanted, component]);
  return component;
}

/*
 * Предпросмотр мини-карты на карточке редукса (Каталог 2.0, часть 2). С 14.12.2026 (владелец: «чтобы была только стандартная … как в игре», «миникарта должна быть
 * на 70 хп и 60 хп в броне», «никаких лишних кнопок … только возможность получения урона и восстановления, делать увеличенной картой не нужно и мигания здоровья»)
 * вид один — «Стандартная», и это сам `minimap.gfx` автора, исполненный проигрывателем `@modovik/gfx/player` (`MinimapGfxLive`): полосы, цвета, хвост и вспышку урона
 * делает его ActionScript, мы зовём его словами игры (`SET_PLAYER_HEALTH`, `SET_PLAYER_ARMOUR`). Радар, стрелку игрока и значок севера ставит игра — их рисует
 * `MinimapGfxLive` поверх фильма. Разбор — `docs/minimap-gfx-live.md`.
 *
 * Прежде «Стандартная» рисовала полосы нашим кодом по описанию из файла (`MinimapPreview` с `look`) и расходилась с «Как в игре» (07.12): толщина и градиент
 * полос, стрелка ниже точки игрока игры, без значка севера, растр в размер окна. «Увеличенная» (радар по Z), «Как в игре», «С бронёй», «Хит-маркер» и «Мигание
 * полосы здоровья» убраны. Файла нет или он не исполнился — та же карта рисуется прежним путём (`MinimapPreview`), органы те же.
 *
 * Органы: «Получение урона» — тот же ход, что демонстрация в редакторе (`minimap-demo.js`): удар уходит сначала в броню, потом в здоровье; «Восстановить» —
 * снова 70 и 60. Начало — здоровье 70, броня 60.
 */

/** Здоровье и броня, с которых открывается предпросмотр и к которым возвращает «Восстановить»; те же числа у кадра печи (`minimap-gfx-scene.js`). */
export { PREVIEW_ARMOR, PREVIEW_HEALTH };
/* Хвост и вспышка, если у мода своих длительностей нет: те же, что у редактора по умолчанию (`DEFAULT_MINIMAP_EFFECTS`). */
const DEFAULT_TRAIL_MS = 620;
const DEFAULT_FLASH_MS = 2100;

const startDemo = (flashId = 0) =>
  restedDemo({
    health: PREVIEW_HEALTH,
    healthStart: PREVIEW_HEALTH,
    armor: PREVIEW_ARMOR,
    armorStart: PREVIEW_ARMOR,
    flashId,
  });

export default function MinimapView({ data, slot, poster = "", onReady }) {
  useTr();
  const { config, look } = data;
  const [gfxFailed, setGfxFailed] = useState(false);
  const live = Boolean(data.gfx) && !gfxFailed;
  /*
   * Проявление (`onReady`): прежний рисунок готов, как только встал в документ (`useArrived`); фильм — когда нарисовал первый кадр на своём месте
   * (`MinimapGfxLive`, `onReady`). Раньше слово «готово» шло через два кадра экрана и у фильма: картинка гасла раньше, чем холст рисовал, — мигание.
   */
  useArrived(live ? null : onReady);
  useEffect(() => {
    if (!gfxFailed) return undefined;
    const frame = requestAnimationFrame(() => onReady?.());
    return () => cancelAnimationFrame(frame);
    // Только смена «фильм не исполнился»: сообщить о прежнем рисунке один раз.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gfxFailed]);
  const MinimapGfxLive = useGfxLive(live);
  /* Место живой карты — там же и того же размера, что рисунок картинки карточки под ней (`minimap-fit.js`): от кадра, а не от окна. */
  const [setLayer, frame, layer] = useBoxSize();
  const { fit, src: slideSrc } = slidePicture(layer);
  /* Какую картинку мерить, известно, когда слой встал в документ: картинка кадра под ним, вне галереи — фото вида. */
  const cropSrc = layer ? slideSrc || poster || "" : null;
  const [measured, setMeasured] = useState(null);
  const crop =
    cropSrc === null
      ? undefined
      : cropSrc === ""
        ? null
        : measured?.src === cropSrc
          ? measured.crop
          : undefined;
  const [bounds, setBounds] = useState(null);
  const sceneBounds = bounds ?? MINIMAP_SCENE_BOUNDS;
  const mapRect =
    frame && bounds ? minimapTarget(frame, crop, sceneBounds, fit) : null;
  const place = mapRect ? placeScene(mapRect, sceneBounds) : null;
  const stacked = useControlsStack(slot, layer, mapRect);
  const [state, setState] = useState(() => startDemo());
  useDemoDecay(state, setState, {
    damageTrailDurationMs:
      config?.effects?.damageTrailDurationMs ?? DEFAULT_TRAIL_MS,
    damageFlashDurationMs:
      config?.effects?.damageFlashDurationMs ?? DEFAULT_FLASH_MS,
  });
  const project = useMemo(
    () => ({ modules: { minimap: config }, minimapLook: look }),
    [config, look],
  );
  const [assetUrls] = useMinimapAssetUrls(project, config);
  const demo = useMemo(
    () => ({ ...MINIMAP_COVER_DEMO, ...(look?.state || {}), ...state }),
    [look, state],
  );
  const controls = (
    <div className="pv-switches" data-stack={stacked ? "" : undefined}>
      <Button
        variant="ghost"
        size="sm"
        title={tr("Один тик урона")}
        onClick={() => setState(nextDemoTick)}
      >
        {tr("Получение урона")}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        title={tr("Восстановить здоровье и броню")}
        onClick={() => setState((current) => startDemo(current.flashId || 0))}
      >
        {tr("Восстановить")}
      </Button>
    </div>
  );
  return (
    <>
      {slot && createPortal(controls, slot)}
      {cropSrc ? (
        <PosterCrop key={cropSrc} src={cropSrc} onCrop={setMeasured} />
      ) : null}
      <div
        ref={setLayer}
        className="pv-minimap"
        data-view="small"
        data-placed={live ? "" : undefined}
      >
        <figure className="pv-minimap-gfx">
          {live ? (
            MinimapGfxLive && (
              <MinimapGfxLive
                gfx={data.gfx}
                textures={data.textures ?? null}
                health={state.health}
                armour={state.armor}
                north={look ? look.north !== false : true}
                place={place}
                onBounds={(found) => setBounds(found ?? MINIMAP_SCENE_BOUNDS)}
                onReady={onReady}
                onFail={() => setGfxFailed(true)}
              />
            )
          ) : (
            <MinimapPreview
              config={config}
              demo={demo}
              look={look}
              assetUrls={assetUrls}
              still={!state.flash && !(state.trail > 0)}
              compact
            />
          )}
        </figure>
      </div>
    </>
  );
}
