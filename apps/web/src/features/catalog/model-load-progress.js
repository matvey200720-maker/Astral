/*
 * Полоса загрузки 3D-модели (`WeaponModelViewer.jsx`), 19.12.2026, лид: GLTFLoader зовёт onProgress на каждом куске из сети, и полоса меняла `width`
 * у `<i>` десятки раз за загрузку — каждый раз с пересчётом стиля и раскладки (трасса смены слайда: ~40 на ствол). Теперь значение идёт шагом 5 %
 * (100 % проходит всегда), а полоса тянется `transform: scaleX` от левого края: раскладка не меняется вовсе.
 */

export const PROGRESS_STEP = 5;
/** Сколько полосы видно сразу, до первых байт (как прежний `Math.max(8, …)`). */
const PROGRESS_FLOOR = 8;

/** Следующее значение полосы: доля загруженного вниз до шага 5 %, не меньше прежнего; без размера — прежнее. Одинаковое значение React не рисует. */
export function steppedProgress(previous, loaded, total) {
  if (!(total > 0)) return previous;
  const share = Math.min(100, Math.round((loaded / total) * 100));
  if (share >= 100) return 100;
  const stepped = Math.floor(share / PROGRESS_STEP) * PROGRESS_STEP;
  return stepped > previous ? stepped : previous;
}

/** Стиль заполнения: ширина у `<i>` всегда 100 % (CSS), видимая часть — масштабом от левого края. */
export const progressFillStyle = (progress) => ({
  transform: `scaleX(${Math.max(PROGRESS_FLOOR, progress) / 100})`,
});
