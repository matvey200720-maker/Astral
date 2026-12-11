import { useEffect, useMemo, useRef, useState } from "react";
import { PhotoSkeleton } from "../../../components/ui/Skeleton.jsx";
import {
  bakeKey,
  bakeRefused,
  bakeableKind,
  bakedInMemory,
  bakedStored,
  recentlyProvisional,
} from "./cover-bake.js";
import { queueDraw } from "./drawn-queue.js";
import {
  NOTHING_TO_TINT,
  storedTint,
  tintKey,
  tintSettled,
  tintedCover,
  tintedInMemory,
} from "./tint-cover.js";

/*
 * Обложка работы без снимка — из её данных (10.12.2026, слово владельца на кадре «Сборки → По коду», «Pink City»: «Сделай, чтобы
 * превьюшки отображали, как мод будет выглядеть. Это везде: в сборках, в библиотеке … Не стандартное, а то, как ты сделал»; и следом:
 * «делай это оптимизированно, не дай бог у людей будет сильно лагать»).
 *
 * Снимка кадра редактора (`works/work-covers.js`) у работы может не быть: она прочитана по чужому коду, сохранена до 25.10.2026, её вид
 * снимок не снимает. Прежде на её месте стояла штатная картинка вида — обычная вода у «Розового моря». Теперь у каждого вида один способ:
 *
 *   • подкраска штатной картинки по цветам работы (`tint-cover.js`, в потоке): вода, асфальт, крона, каркас остановки, небо, свет фонаря,
 *     фасад арены, щит — лёгкая и честная: это тот же кадр нашего предпросмотра, только в цветах работы;
 *   • лёгкий рисователь вида на 2D-холсте в печи вне экрана (`cover-oven.jsx`): зоны, зоны каптов, прострелы, залазы, расписание — без WebGL;
 *   • иначе штатная картинка. 3D-сцены (здания, деревья, остановки из листов игры) в печь не идут: сборка сцены в окне — заметный рывок,
 *     а лучше лёгкая подкраска, чем лаги.
 *
 * Готовое берётся из хранилища обложек (IndexedDB) сразу; рисунок — только для плитки у края экрана (`IntersectionObserver`), один раз
 * на работу и в общей очереди (`drawn-queue.js`: по одному, в простое окна). Пока ничего нет — плашка того же места, без сдвига вёрстки;
 * дольше `STOCK_AFTER_MS` — штатная картинка, пока рисунок не придёт. Работа во всех разделах «как в игре» (красить нечего) — штатная:
 * она и есть честная обложка.
 */

/* Размер рисунка печи — как у штатных обложек и снимков работ: 16:10, вдвое плотнее плитки 320×200. */
export const DRAWN_SIZE = Object.freeze({ width: 320, height: 200, ratio: 2 });

/*
 * Виды, которые печь рисует: их рисователь — 2D-холст по данным мода (оболочки зон, растр прострелов, метки залазов, лист расписания), без
 * WebGL и без сцены из игры. Метки и GPS, интерьеры проектов и Majestic рисуют схему, а не кадр нашего предпросмотра, — нарисованное
 * вместо кадра на обложку не ставим (правило 25.10.2026).
 */
const OVEN_KINDS = new Set([
  "zones",
  "captzones",
  "wallbang",
  "climbs",
  "schedule",
]);

/** Рисует ли печь работу этого вида. */
export const ovenDrawsKind = (kind) =>
  OVEN_KINDS.has(kind) && bakeableKind(kind);

/* Сколько плитка показывает плашку, прежде чем поставить штатную картинку на время рисунка. */
const STOCK_AFTER_MS = 3000;

function whenNearScreen(element, callback) {
  if (typeof IntersectionObserver !== "function") return () => {};
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        callback();
      }
    },
    { rootMargin: "200px" },
  );
  observer.observe(element);
  return () => observer.disconnect();
}

/** Чем рисовать работу вида `kind`: подкраска (`tint`), печь (`oven`) или ничем — тогда штатная картинка, как прежде. */
export function drawnCoverPlan({
  kind,
  projectId = "",
  state = null,
  stockUrl = null,
}) {
  const spec = { kind, projectId, state };
  const tint = tintKey(kind, state, stockUrl);
  const oven = !tint && ovenDrawsKind(kind) ? bakeKey(spec, DRAWN_SIZE) : null;
  return { spec, oven, tint };
}

function firstPicture(plan) {
  const baked = bakedInMemory(plan.oven);
  if (baked?.url) return { url: baked.url, drawn: "drawn" };
  const tinted = tintedInMemory(plan.tint);
  if (tinted) return { url: tinted, drawn: "tinted" };
  return { url: null, drawn: "" };
}

/* Больше ждать нечего: рисунок уже есть, печь отказала или недавно вышла временным кадром, подкраска посчитана. */
function nothingToWait(plan) {
  if (firstPicture(plan).url) return true;
  if (plan.tint) return tintSettled(plan.tint);
  if (plan.oven)
    return bakeRefused(plan.oven) || recentlyProvisional(plan.oven);
  return true;
}

export default function DrawnCover({
  kind,
  projectId = "",
  state = null,
  stockUrl = null,
  delay = 0,
}) {
  const rootRef = useRef(null);
  const plan = useMemo(
    () => drawnCoverPlan({ kind, projectId, state, stockUrl }),
    [kind, projectId, state, stockUrl],
  );
  const [picture, setPicture] = useState(() => firstPicture(plan));
  const [settled, setSettled] = useState(() => nothingToWait(plan));

  useEffect(() => {
    setPicture(firstPicture(plan));
    if (nothingToWait(plan)) {
      setSettled(true);
      return undefined;
    }
    setSettled(false);
    const element = rootRef.current;
    if (!element) return undefined;
    const drawn = plan.oven ? "drawn" : "tinted";
    let alive = true;
    let patience = 0;
    let unqueue = () => {};
    let oven = null;
    const finish = (url) => {
      if (!alive) return;
      if (url) setPicture({ url, drawn });
      setSettled(true);
    };
    const stop = whenNearScreen(element, async () => {
      patience = setTimeout(() => {
        if (alive) setSettled(true);
      }, STOCK_AFTER_MS);
      /* Готовое с прошлых запусков — сразу, без очереди: чтение IndexedDB идёт мимо главного потока. */
      const stored = plan.oven
        ? (await bakedStored(plan.oven).catch(() => null))?.url
        : await storedTint(plan.tint).catch(() => null);
      if (!alive) return;
      if (stored) {
        /* «Красить нечего» с прошлого запуска — штатная картинка сразу. */
        finish(stored === NOTHING_TO_TINT ? null : stored);
        return;
      }
      /* Рисунок — в общей очереди: по одному, в простое окна. */
      unqueue = queueDraw(async () => {
        if (!alive) return;
        if (plan.tint) {
          finish(await tintedCover(kind, state, stockUrl));
          return;
        }
        try {
          oven = await import("./cover-oven.jsx");
          if (!alive) return;
          finish(
            await oven.bakeCover(plan.oven, plan.spec, DRAWN_SIZE, {
              priority: 1,
            }),
          );
        } catch {
          finish(null);
        }
      });
    });
    return () => {
      alive = false;
      clearTimeout(patience);
      stop();
      unqueue();
      /* Плитка ушла, а рисунок печи ещё в её очереди: он больше не нужен. Начатый допекается и ляжет в хранилище. */
      if (oven && plan.oven) oven.releaseCover(plan.oven);
    };
    // План — вся работа обложки: вид, работа и штатная картинка.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  const phase = picture.url ? picture.drawn : settled ? "stock" : "pending";
  return (
    <span
      ref={rootRef}
      className="workshop-cover"
      data-cover={kind}
      data-drawn={phase}
      aria-hidden="true"
    >
      {phase === "pending" && <PhotoSkeleton delay={delay} />}
      {picture.url ? (
        <img
          className="workshop-cover-image workshop-cover-drawn"
          data-photo=""
          src={picture.url}
          alt=""
          draggable="false"
          decoding="async"
        />
      ) : settled && stockUrl ? (
        <>
          <PhotoSkeleton delay={delay} />
          <img
            className="workshop-cover-image workshop-cover-stock"
            data-photo=""
            src={stockUrl}
            alt=""
            draggable="false"
            decoding="async"
          />
        </>
      ) : null}
    </span>
  );
}
