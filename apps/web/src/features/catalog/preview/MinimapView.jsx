import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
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
import { PREVIEW_ARMOR, PREVIEW_HEALTH } from "./minimap-gfx-scene.js";
import { useArrived } from "./use-arrived.js";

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

export default function MinimapView({ data, slot, onReady }) {
  useTr();
  useArrived(onReady);
  const { config, look } = data;
  const [gfxFailed, setGfxFailed] = useState(false);
  const live = Boolean(data.gfx) && !gfxFailed;
  const MinimapGfxLive = useGfxLive(live);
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
    <div className="pv-switches">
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
      <div className="pv-minimap" data-view="small">
        <figure className="pv-minimap-gfx">
          {live ? (
            MinimapGfxLive && (
              <MinimapGfxLive
                gfx={data.gfx}
                textures={data.textures ?? null}
                health={state.health}
                armour={state.armor}
                north={look ? look.north !== false : true}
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
