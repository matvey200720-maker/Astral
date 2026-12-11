import { startTransition, useEffect, useRef, useState } from "react";
import { toneOf } from "./world-map/tone-preview.js";

/*
 * Живая подложка: картинка обработанной карты, которая идёт за ползунком.
 *
 * Пересчёт подложки — асинхронная работа на десятки миллисекунд, а правки
 * сыплются чаще: мышь шлёт их на каждый кадр. Правило простое. Пока человек
 * ведёт ползунок, считается черновик (плитки в половинном размере) — не чаще
 * одного за раз и всегда по самому свежему стилю: устаревший на полпути
 * расчёт не показывается. Когда правки прекратились, один раз считается
 * полный размер. Черновик не может лечь поверх полного кадра того же стиля.
 *
 * Данные, а не правка (19.10.2026): плитки, геометрия, картинка и текстура приезжают
 * по одной, пять раз за открытие карты (`stamp` растёт, `rasterKey` тот же). Раньше каждый
 * приезд считал свой черновик и ждал полных 260 мс: открытие давало два лишних растра и
 * картинка «устаивалась» к 750 мс. Теперь после первой картинки приезд данных черновика не
 * просит и ждёт полный кадр только `DATA_DELAY_MS` — склейка приездов в один растр. Черновики
 * остаются для правки (ползунок): там их смысл — идти за рукой.
 *
 * Таймеры — `setTimeout`, а не кадр анимации: в свёрнутом окне кадры не
 * тикают, а подложка обязана досчитаться и там.
 *
 * `pending` — правка уже есть, а полного кадра под неё ещё нет: сцена
 * показывает прежнюю картинку и метку «перерисовываю», а не замирает.
 */

/*
 * Тон (10.12.2026, альфа 154: «ползунки яркости фризят»). Правка только тона (`toneFreeKey` тот же, `rasterKey`
 * другой) черновика не просит: кадр показывает новый тон фильтром поверх прежней картинки
 * (`world-map/MapTonePreview.jsx`), а полуразмерный черновик только размыл бы её на полсекунды. У картинки —
 * тон, с которым её считали (`tone`), по нему фильтр и знает, от чего отсчитывать. Новая картинка встаёт уже
 * раскодированной: подмена ссылки у SVG-картинки без этого показывала кадр без подложки.
 */

/*
 * Картинка «как есть» (11.12.2026, альфа 156: «отпускание тона фризит»). Пока тон шаблона нейтральный, запечки нет:
 * окно показывает саму картинку шаблона (`asIs`). Первая правка тона на ней шла черновиком и полным растром, а сцена
 * пересобиралась на каждый шаг: фиксация без растра, приезд черновика, приезд полного (замер в Electron, ×4: сцена
 * окна 5 раз, сцена игры 2, цвета подписей 3). Теперь картинка «как есть» — тоже показанная картинка с тоном
 * запечки «нейтральный»: правку только тона держит фильтр кадра, черновика нет, сцена ждёт полный растр
 * (`scene-config.js`).
 */

/** Не чаще одного черновика за этот интервал: быстрее глаз не различит. */
const DRAFT_INTERVAL_MS = 50;
/** Пауза после последней правки, после которой считается полный размер. */
const FULL_DELAY_MS = 260;
/** То же после приезда данных (плитки, геометрия, картинка): человек ничего не двигает, ждать нечего. */
const DATA_DELAY_MS = 90;

/* Картинка встаёт раскодированной; нет `decode` (тесты) или сбой — встаёт как есть. Ссылка на неё живёт до
   следующей подмены: раскодированное держит она. */
function decodedPicture(href) {
  const Picture = globalThis.Image;
  if (!href || typeof Picture === "undefined") return Promise.resolve(null);
  const picture = new Picture();
  picture.src = href;
  if (typeof picture.decode !== "function") return Promise.resolve(picture);
  return picture.decode().then(
    () => picture,
    () => picture,
  );
}

/**
 * @param {object} processor `createMapBaseProcessor()`
 * @param {object} base `config.base`
 * @param {string} rasterKey меняется, когда правка меняет пиксели подложки
 * @param {number} stamp растёт, когда у процессора новые плитки или текстура
 * @param {string} [toneFreeKey] тот же ключ без полей тона: не изменился — правка только тона
 * @returns {{raster: {href: string, quality: "draft"|"full", tone: object}|null, pending: boolean, asIs: boolean}}
 */
export function useMapBaseRaster(processor, base, rasterKey, stamp, toneFreeKey) {
  const [raster, setRaster] = useState(null);
  const [pending, setPending] = useState(false);
  /* Окно показывает подложку как есть: обрабатывать нечего, растра нет. */
  const [asIs, setAsIs] = useState(false);
  const work = useRef({
    base,
    version: 0,
    /* Версия последней правки человека (`rasterKey`): черновик нужен только ей и первой картинке. */
    editVersion: 0,
    /* Чем была последняя перемена: правкой или приездом данных. */
    lastChange: "edit",
    rasterKey: null,
    toneFreeKey: null,
    /* Последняя перемена — только тон на показанной картинке: метку «занято» не поднимать, вид держит фильтр. */
    quiet: false,
    /* На экране подложка как есть (растра нет, и он не нужен был): для правки тона это тоже показанная картинка. */
    asIs: false,
    /* Раскодированная картинка на экране (держит раскодированное). */
    picture: null,
    changedAt: 0,
    draftVersion: 0,
    fullVersion: 0,
    lastDraftAt: 0,
    busy: false,
    timer: 0,
    shown: null,
    alive: true,
  });
  work.current.base = base;

  useEffect(() => {
    const state = work.current;
    state.alive = true;
    return () => {
      state.alive = false;
      clearTimeout(state.timer);
      if (state.shown?.href) URL.revokeObjectURL(state.shown.href);
      state.shown = null;
    };
  }, []);

  useEffect(() => {
    const state = work.current;

    const show = (next) => {
      const previous = state.shown;
      state.shown = next;
      setRaster(next);
      if (next) {
        state.asIs = false;
        setAsIs(false);
      }
      /* Прежняя картинка отпускается с запасом: сцена держит её ссылку до
         следующей отрисовки, а браузер — до конца декодирования новой. */
      if (previous?.href)
        setTimeout(() => URL.revokeObjectURL(previous.href), 1500);
    };

    const pump = () => {
      if (!state.alive || state.busy) return;
      clearTimeout(state.timer);
      /* Одной картинкой окно показывает и плитки игры как есть: у шести
         плиток встык на приближении видны стыки (`windowRaster`). */
      const shown = processor.windowRaster ? processor.windowRaster(state.base) : processor.active(state.base);
      if (!shown) {
        state.draftVersion = state.version;
        state.fullVersion = state.version;
        setPending(false);
        if (state.shown) show(null);
        state.asIs = true;
        setAsIs(true);
        return;
      }
      const now = Date.now();
      /* Пока картинки нет, черновик нужен любой перемене (первая картинка — как можно раньше); когда есть —
         только правке человека, а приезд данных ждёт полного кадра. */
      const draftTarget = state.shown ? state.editVersion : state.version;
      const quality =
        state.draftVersion < draftTarget
          ? "draft"
          : state.fullVersion < state.version
            ? "full"
            : null;
      if (!quality) {
        setPending(false);
        return;
      }
      /* Метка «занято» — это перерисовка всего редактора (хук стоит в его корне), дважды на каждую запечку. */
      if (!state.quiet) setPending(true);
      const dueAt =
        quality === "draft"
          ? state.lastDraftAt + DRAFT_INTERVAL_MS
          : state.changedAt + (state.lastChange === "edit" ? FULL_DELAY_MS : DATA_DELAY_MS);
      if (dueAt > now) {
        state.timer = setTimeout(pump, dueAt - now);
        return;
      }
      const version = state.version;
      const tone = toneOf(state.base);
      state.busy = true;
      if (quality === "draft") state.lastDraftAt = now;
      let picture = null;
      processor
        .preview(state.base, quality)
        .catch(() => null)
        .then((result) =>
          decodedPicture(result?.href).then((ready) => {
            picture = ready;
            return result ? { ...result, tone } : result;
          }),
        )
        .then((result) => {
          state.busy = false;
          if (!state.alive) {
            if (result?.href) URL.revokeObjectURL(result.href);
            return;
          }
          /* Черновик, который процессор отдал сразу полным (склейка плиток
             как есть), второй раз не считается. */
          if (quality === "draft" && result?.quality !== "full") state.draftVersion = version;
          else {
            state.draftVersion = Math.max(state.draftVersion, version);
            state.fullVersion = version;
          }
          /* Устаревший полный кадр не показывается: стиль уже другой, а
             черновик свежего стиля человек увидит через мгновение. */
          const stale = quality === "full" && version < state.version;
          const land = () => {
            if (result && !stale) {
              state.picture = picture;
              show(result);
            } else if (result?.href) URL.revokeObjectURL(result.href);
            pump();
          };
          /* Полная картинка ложится переходом: под ней перерисовывается весь редактор (замер в Electron, ×4:
             150 мс одной задачей), а переход дробит эту работу между кадрами. Черновик — сразу: его ждут под рукой. */
          if (quality === "full") startTransition(land);
          else land();
        });
    };

    state.version += 1;
    /* Первая перемена и смена ключа — правка; росла только метка `stamp` — приехали данные. */
    const edit = state.rasterKey === null || state.rasterKey !== rasterKey;
    /* Правка только тона на показанной картинке (растр или подложка как есть): черновик не нужен, тон держит фильтр кадра. */
    const toneOnly =
      edit &&
      (Boolean(state.shown) || state.asIs) &&
      toneFreeKey !== undefined &&
      state.toneFreeKey === toneFreeKey;
    state.rasterKey = rasterKey;
    state.toneFreeKey = toneFreeKey ?? null;
    state.lastChange = edit ? "edit" : "data";
    if (edit) state.quiet = toneOnly;
    if (edit && !toneOnly) state.editVersion = state.version;
    /* Растра ещё нет: черновик по правилу «первая картинка как можно раньше» не нужен — картинка уже на экране. */
    if (toneOnly && !state.shown) state.draftVersion = state.version;
    state.changedAt = Date.now();
    /* Запуск — своей задачей, а не внутри фиксации правки: таблица цвета и первый кусок запечки (замер в
       Electron, ×4: до 40 мс) иначе приклеиваются к перерисовке всего редактора одной долгой задачей. */
    clearTimeout(state.timer);
    state.timer = setTimeout(pump, 0);
    // Процессор живёт столько же, сколько редактор: в зависимостях он лишний.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rasterKey, stamp]);

  return { raster, pending, asIs };
}
