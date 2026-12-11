/*
 * Тон подложки на лету: общее для панели и кадра большой карты (`tone-preview.js` — зачем и как).
 *
 * `MapTonePreviewProvider` — один на редактор: хранилище живого тона и тон, принятый в проекте. Ползунки тона
 * (`useToneLive`) пишут в хранилище, пока их тянут; картинки подложки (`ToneImage`) подписаны на него и одни
 * перерисовываются — сцена, подписи, зоны и панель за ползунком не идут.
 */
import {
  createContext,
  createElement as el,
  Fragment,
  useContext,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  createTonePreview,
  targetTone,
  toneFilterSteps,
  toneKey,
  toneOf,
  tonePlan,
} from "./tone-preview.js";

const ToneContext = createContext(null);
const NOT_ID_CHAR = /[^A-Za-z0-9_-]/g;
const quiet = () => () => {};
const nothing = () => null;

/** Обёртка редактора: живой тон и тон проекта (`config.base`). */
export function MapTonePreviewProvider({ base, children }) {
  const [store] = useState(createTonePreview);
  const committedKey = toneKey(toneOf(base));
  const value = useMemo(
    () => ({ store, committed: toneOf(base) }),
    // Тон проекта меняется только с его полями: остальная правка `base` обёртки не будит.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, committedKey],
  );
  return el(ToneContext.Provider, { value }, children);
}

/**
 * Для ползунка тона: `onLive(value | null)` по полю `base` — пока тянут, значение уходит в живой тон, а не в проект.
 * Вне редактора карты (нет обёртки) — `undefined`, и ползунок правит проект как раньше.
 */
export function useToneLive(field) {
  const context = useContext(ToneContext);
  const store = context?.store;
  return useMemo(
    () =>
      store
        ? (value) => store.set(value === null ? null : { [field]: value })
        : undefined,
    [store, field],
  );
}

/**
 * Картинка подложки, запечённая тоном `baked`: показывает тон, который должен быть виден сейчас (под рукой или
 * принятый в проекте), SVG-фильтром поверх запечки. Тон тот же — без фильтра (фильтр стоит кадра видеочипу).
 */
export function ToneImage({ baked, children }) {
  const context = useContext(ToneContext);
  const live = useSyncExternalStore(
    context ? context.store.subscribe : quiet,
    context ? context.store.get : nothing,
  );
  const id = `wm-tone-${useId().replace(NOT_ID_CHAR, "")}`;
  const plan = context
    ? tonePlan(targetTone(context.committed, live), baked)
    : null;
  /* Строение одно и то же с фильтром и без: смена тона не пересоздаёт саму картинку (иначе её раскодирование заново). */
  const defs = plan
    ? el(
        "defs",
        null,
        el(
          "filter",
          { id, colorInterpolationFilters: "sRGB" },
          ...toneFilterSteps(plan).map((step, at) =>
            el(step.tag, { key: at, ...step.attrs }),
          ),
        ),
      )
    : null;
  const look = plan ? { style: { filter: `url(#${id})` } } : null;
  return el(Fragment, null, defs, el("g", look, children));
}
