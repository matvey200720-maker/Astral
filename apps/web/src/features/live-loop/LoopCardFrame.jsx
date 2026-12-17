import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { prefetchPtfxBase, usePtfxBase } from "../../components/desktop/workshop/ptfx/ptfx-base-store.js";
import LoopEffectStage from "./LoopEffectStage.jsx";
import { HUD_LOOP_MODES, loadLoopPreview, loopModeOfPart } from "./loop-preview-source.js";
import { useFxLoop } from "./useFxLoop.js";

const ReticleLoopView = lazy(() => import("../catalog/preview/ReticleLoopView.jsx"));
const MinimapLoopView = lazy(() => import("../catalog/preview/MinimapLoopView.jsx"));

/*
 * Живой кадр карточки каталога (карусель, `size="card"`): поверх обложки части-эффекта — петля из игры с эффектом автора (`docs/fx-loops.md`). Без органов, общий контекст окна,
 * плиты по ширине кадра: сначала 640 × 360 (быстро качаются), широкой карточке — 1920 × 1080 на ходу, как у «Полного предпросмотра» (`plate-size.js`, 12.12.2026). Пока данные части читаются или петли нет, на месте обложки остаётся её картинка, и ничего лишнего не рисуется: плашек, загрузчика и подписей у карточки нет.
 * Читаются только нужные рисовальщику файлы (`loadLoopPreview`), один раз на часть и версию.
 *
 * Мини-карта и прицел (06.12.2026): поверх записи из игры — HUD автора, а не эффект. Мини-карта — на одном кадре игры без прогулки (`MinimapLoopView`), прицел — сеткой оружий на стрельбе
 * (`ReticleLoopView`: подписи оружий в ячейках есть, подписи состояния нет). Данные — те же, что у «Предпросмотра» (`loadPartPreview`).
 */
export default function LoopCardFrame({ part, deps = null, onShown = null }) {
  const mode = loopModeOfPart(part);
  if (HUD_LOOP_MODES.includes(mode)) return <HudLoopCard part={part} mode={mode} deps={deps} onShown={onShown} />;
  return <EffectLoopCard part={part} mode={mode} deps={deps} onShown={onShown} />;
}

/*
 * `onShown(true)` — живой кадр на экране (нарисован первый кадр петли), `onShown(false)` — его нет: петля снята, не открылась или вид ушёл. Карточка прячет обложку
 * под живым кадром только на это время (`CardGallery`, `data-live-shown`): раньше первого кадра — не прячет, иначе мигнул бы пустой кадр.
 */
function useReportShown(visible, onShown) {
  useEffect(() => {
    onShown?.(visible);
  }, [visible, onShown]);
  useEffect(() => () => onShown?.(false), [onShown]);
}

const KIND_OF_HUD_MODE = Object.freeze({ minimap: "minimap", aim: "crosshair" });

async function loadHudData(part, kind) {
  const { loadPartPreview } = await import("../catalog/preview/preview-source.js");
  return loadPartPreview(part, kind);
}

function HudLoopCard({ part, mode, deps, onShown }) {
  const kind = KIND_OF_HUD_MODE[mode];
  const [data, setData] = useState(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let alive = true;
    setData(null);
    setShown(false);
    (deps?.loadPart || loadHudData)(part, kind).then(
      (next) => alive && setData(next),
      () => {},
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- читается часть, что стояла при показе; новая запись той же части вид не трогает
  }, [part?.id, kind]);
  const onDrawn = useCallback(() => setShown(true), []);
  useReportShown(Boolean(data) && shown, onShown);
  if (!data) return null;
  const common = { data, size: "card", source: deps?.source || null, ...(deps?.createPlayer ? { createPlayer: deps.createPlayer } : {}) };
  return (
    <div className="xw-slide-live" aria-hidden="true" data-fx-card="" data-hud-loop={mode} data-shown={shown ? "" : undefined}>
      <Suspense fallback={null}>{mode === "minimap" ? <MinimapLoopView {...common} onReady={onDrawn} /> : <ReticleLoopView {...common} onShown={onDrawn} />}</Suspense>
    </div>
  );
}

function EffectLoopCard({ part, mode, deps, onShown }) {
  const [data, setData] = useState(null);
  const ptfx = usePtfxBase();
  useEffect(() => {
    prefetchPtfxBase();
  }, []);
  useEffect(() => {
    if (!mode) return undefined;
    let alive = true;
    setData(null);
    (deps?.loadLoop || loadLoopPreview)(part, mode).then(
      (next) => alive && setData(next),
      () => {},
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- читается часть, что стояла при показе; новая запись той же части вид не трогает
  }, [part?.id, mode]);
  const loop = useFxLoop({ mode, bone: mode === "hit" ? "chest" : undefined, weaponGroups: data?.weaponGroups, enabled: Boolean(data), source: deps?.source || null });
  /* Холст проявляется поверх обложки, когда петля нарисовала первый кадр; до того видна обложка. */
  const [shown, setShown] = useState(false);
  const onStatus = useCallback((status) => setShown(Boolean(status.shown)), []);
  useReportShown(Boolean(data) && loop.status === "ready" && shown, onShown);
  if (!data || loop.status !== "ready") return null;
  return (
    <div className="xw-slide-live" aria-hidden="true" data-fx-card="" data-shown={shown ? "" : undefined}>
      <LoopEffectStage data={data} loop={loop} base={ptfx.base} size="card" controls={false} share onStatus={onStatus} source={deps?.source || null} createStage={deps?.createStage} createPlayer={deps?.createPlayer} />
    </div>
  );
}
