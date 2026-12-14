import { useLayoutEffect } from "react";

/*
 * Ряд органов над кадром в одну линию (`StageBar line`, владелец 14.12.2026: «должно быть в линию, не заходить друг
 * на друга, не уходить на второй ряд; если уменьшаю окно — оно просто уменьшается»).
 *
 * Ряд не переносится и не наезжает на соседей: когда он шире места, он сам становится теснее — ступенями, пока не
 * влезет. Ступень стоит в `data-fit` ряда, а что на ней уходит, говорят классы органов (`editor-shell.css`):
 *
 *   0 — всё как есть;
 *   1 — у органов со значком подпись прячется (остаётся в подсказке и для читалки), лишние слова уходят
 *       (`fit-drop-1`);
 *   2 — самое тесное: уходят и слова второго ряда важности (`fit-drop-2`), подписи кнопок — в значок.
 *
 * Мерка — настоящая: ряд выставляют на ступень, смотрят, помещается ли он в свою коробку (`scrollWidth` против
 * `clientWidth`), и берут первую, где помещается. Поэтому длинные подписи de и pl не требуют своих порогов — они
 * просто сворачиваются раньше русских. Всё идёт до отрисовки (слой, наблюдатели срабатывают раньше кадра), так что
 * промежуточных ступеней человек не видит.
 */

/** Последняя ступень: теснее ряд не бывает. */
export const STAGE_FIT_LAST = 2;

/** Ширина ряда не меньше пикселя запаса: дробные размеры дают `scrollWidth` на 1 больше `clientWidth`. */
const SLACK = 1;

/** Ступень, на которой ряд помещается в свою коробку; ряд остаётся выставленным на ней. */
export function fitStageBar(bar) {
  let level = 0;
  bar.dataset.fit = "0";
  while (level < STAGE_FIT_LAST && bar.scrollWidth > bar.clientWidth + SLACK) {
    level += 1;
    bar.dataset.fit = String(level);
  }
  return level;
}

/**
 * Подгоняет ряд при каждой перемене: ширины кадра, состава ряда, подписей (смена языка) и шрифтов.
 *
 * @param {{ current: HTMLElement | null }} ref Ряд.
 * @param {boolean} enabled Ряд в линию (`StageBar line`); без этого ничего не делает.
 */
export default function useStageFit(ref, enabled) {
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!enabled || !bar) return undefined;
    let fitting = false;
    const fit = () => {
      if (fitting) return;
      fitting = true;
      fitStageBar(bar);
      fitting = false;
    };
    fit();
    if (typeof ResizeObserver !== "function") return undefined;
    /* Кадр меняет ширину вместе с окном, колонками и панелью: ряд живёт в его коробке. Сам ряд тоже наблюдаем:
       коробка, к которой он прижат (`max-width: calc(100% - 24px)`), не всегда его родитель, а подгонка при том же
       размере ничего не меняет — повтор идёт вхолостую. */
    const resize = new ResizeObserver(fit);
    if (bar.parentElement) resize.observe(bar.parentElement);
    resize.observe(bar);
    /* Состав и подписи ряда: язык, разрешение, выбранный режим меняют ширину без смены кадра. */
    const mutations =
      typeof MutationObserver === "function" ? new MutationObserver(fit) : null;
    mutations?.observe(bar, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    let alive = true;
    document.fonts?.ready?.then(() => {
      if (alive) fit();
    });
    /* Шрифт может догрузиться позже первой подгонки (медленный ПК): подписи станут шире без перемены кадра. */
    const fonts = document.fonts;
    fonts?.addEventListener?.("loadingdone", fit);
    return () => {
      alive = false;
      fonts?.removeEventListener?.("loadingdone", fit);
      resize.disconnect();
      mutations?.disconnect();
    };
  }, [ref, enabled]);
}
