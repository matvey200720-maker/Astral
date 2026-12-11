// Проект для сборки сцены карты. Пока подложка запечена (растр несёт тон сам: у сцены фильтр
// none и пустой слой тинта, `buildMapScene`), поля тона сцене не нужны: правка только тона
// отдаёт прежний проект, и сцены игры и окна не пересобираются (замер в Electron, ×4: сборка
// 33–59 мс, на отпускание ползунка их было 2–4, вся работа — в рендере корня редактора).
//
// Подложка как есть (11.12.2026): тон нейтральный, запечки нет, окно показывает картинку шаблона. Первая правка тона
// тоже не пересобирает сцену: картинка в ней помечена нейтральным тоном, и новый тон кадр показывает тем же фильтром,
// что под рукой, пока не приедет полный растр (`useMapBaseRaster.js`). Сцена с тоном в стиле слоя (не нейтральная,
// без растра) так не держится: её картинка фильтра не получает.
import { useRef } from "react";
import { baseFilter } from "@modovik/vector-map";
import { TONE_FIELDS } from "../world-map/tone-preview.js";

const TONE = new Set(TONE_FIELDS);

// Тон не виден в стиле слоя подложки: фильтра нет и слой тинта пуст (как решает `buildMapScene`; цвет тинта при силе 0
// не в счёт) — картинки такой сцены помечены нейтральным тоном, и тон проекта им даёт фильтр кадра.
const neutralBase = (config) =>
  Boolean(config?.base) &&
  baseFilter(config.base) === "none" &&
  !config.base.tintOpacity;

const sameKeys = (a, b) => Object.keys(a).length === Object.keys(b).length;

// Проекты отличаются только полями тона в `base` (сравнение по Object.is, как у памяти сцены).
export function sameExceptTone(kept, next) {
  if (kept === next) return true;
  if (!kept || !next || !sameKeys(kept, next)) return false;
  for (const key of Object.keys(next)) {
    if (key !== "base" && !Object.is(kept[key], next[key])) return false;
  }
  const [was, now] = [kept.base, next.base];
  if (was === now) return true;
  if (!was || !now || !sameKeys(was, now)) return false;
  return Object.keys(now).every(
    (key) => TONE.has(key) || Object.is(was[key], now[key]),
  );
}

// `processed` — сцена строится по запечённой подложке (`baseProcessed` контекста карты); `asIs` — на экране подложка
// как есть, без растра (`useMapBaseRaster`).
export function useSceneConfig(config, processed, asIs = false) {
  const kept = useRef(null);
  const held = processed || (asIs && neutralBase(kept.current));
  const steady = held && sameExceptTone(kept.current, config);
  if (!steady) kept.current = config;
  return kept.current;
}
