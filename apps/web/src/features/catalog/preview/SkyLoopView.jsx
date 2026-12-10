import { useEffect, useRef, useState } from "react";
import { tr, useTr } from "../../../locales/ui.js";
import { detectInstallations, hasDesktopBridge } from "../../../api.js";
import { pickLegacy } from "../../workshop/install-queue/game-root.js";
import { partSkyInput } from "../part-covers/part-sky-input.js";
import { SKY_LOOP } from "../part-covers/sky-loop-layer.js";

/*
 * Живая петля суток «только небо» (05.12.2026): тот же слой (`part-covers/sky-loop-layer.js`) и та же подготовка (`sky-loop-prepare.js`), что у запекаемого ролика каталога.
 * Небо и цвета — из таймцикла автора (`data.project`), облака — файлы облаков автора (`data.cloudSources`) или облачные шапки игры. Правка проекта приходит новым
 * `data.project`: небо пересобирается из уже прочитанной основы, и следующий кадр уже новый. Нет игры или чего-то из неба не прочиталось — кадра нет, образец не
 * подставляется. Кадры по требованию: цикл просит кадр только пока окно видно; частота — как у ролика (`SKY_LOOP.fps`).
 */

const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

async function legacyRoot() {
  if (!hasDesktopBridge()) return "";
  const games = await Promise.resolve(detectInstallations()).catch(() => []);
  return pickLegacy(Array.isArray(games) ? games : [])?.path || "";
}

const skyOf = (data) => ({ ...partSkyInput({ project: data?.project ?? null }), cloudSources: data?.cloudSources ?? null });

export default function SkyLoopView({ data, onReady }) {
  useTr();
  const canvasRef = useRef(null);
  const preparedRef = useRef(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const [failure, setFailure] = useState("");

  /* Подготовка: чтение неба и облаков игры, шапки, листы — один раз на открытие. */
  useEffect(() => {
    let alive = true;
    let frame = 0;
    (async () => {
      const [{ prepareSkyLoop }, gameRoot] = await Promise.all([import("../part-covers/sky-loop-prepare.js"), legacyRoot()]);
      const prepared = await prepareSkyLoop({ gameRoot, sky: skyOf(dataRef.current), canvas: canvasRef.current });
      if (!alive) {
        prepared.dispose?.();
        return;
      }
      if (prepared.reason) {
        setFailure(prepared.reason);
        return;
      }
      preparedRef.current = prepared;
      const size = { width: SKY_LOOP.width, height: SKY_LOOP.height };
      const reduced = prefersReducedMotion();
      const started = performance.now();
      let last = -Infinity;
      const paint = (now) => {
        if (!alive) return;
        const tMs = reduced ? 0 : now - started;
        /* Кадр не чаще частоты ролика: час меняется медленно, чаще рисовать незачем. */
        if (tMs - last >= 1000 / SKY_LOOP.fps || tMs === 0) {
          last = tMs;
          prepared.layer.draw(null, { index: 0, tMs, cycle: Math.floor(tMs / SKY_LOOP.durationMs), size });
        }
        if (!reduced) frame = requestAnimationFrame(paint);
      };
      paint(started);
      onReady?.();
    })().catch((error) => alive && setFailure(String(error?.message || error)));
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      preparedRef.current?.dispose?.();
      preparedRef.current = null;
    };
    // `onReady` — колбэк окна: смена не должна заново читать игру.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Правка таймцикла в мастерской: небо из новой модели, следующий кадр новый. */
  const project = data?.project;
  const cloudSources = data?.cloudSources;
  useEffect(() => {
    preparedRef.current?.setSky(skyOf({ project, cloudSources }));
  }, [project, cloudSources]);

  return (
    <div className="pv-sky-loop" data-failed={failure ? "true" : undefined} data-reason={failure || undefined}>
      <canvas ref={canvasRef} width={SKY_LOOP.width} height={SKY_LOOP.height} aria-hidden="true" />
      {/* Отказ (нет игры, файлы неба не прочитались) — слова поверх кадра, а не чёрный холст; вкладки окна остаются. Причина для разбора — в `data-reason`. */}
      {failure && (
        <p className="pv-refusal pv-loop-refusal" role="status">
          {tr("Анимацию суток не собрать: файлы игры или части не прочитались")}
        </p>
      )}
    </div>
  );
}
