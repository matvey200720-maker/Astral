import { useEffect, useState } from "react";
import { watchNear } from "../../../features/clothing/near-view.js";
import { useRenderFill } from "../../ui/frame-crop.js";

/*
 * Картинка половины пары строки «Загрузок» (владелец, 10.12.2026: «чтобы они по размерам слева и справа были одинаковыми»): вещь вписывается в половину
 * по своей рамке — по рисунку, а не по краю файла, — с одним полем на обе стороны. Снимок вещи игры несёт вокруг вещи прозрачное поле, обложка мода —
 * нет, и раньше брюки слева выходили крошечными рядом с кроссовками во весь квадрат.
 *
 * Рамку рисунка меряет поток (`frame-crop.js`: замер в воркере, один на адрес, кэш на время окна, после прокрутки), окно только ставит готовый стиль.
 * Меряются только строки у края видимой части (`watchNear`, запас 240 px): длинный список не ставит в поток все картинки разом.
 * Рамки нет (фото без ровного поля, рисунок уже во весь файл) или замер не вышел — картинка целиком с тем же полем (`object-fit: contain`, CSS пары).
 * Пока замер едет — картинка не показывается, чтобы не прыгала.
 */
export const PAIR_FIT = Object.freeze({ fallback: "contain", margin: 0.08 });
export const PAIR_NEAR_PX = 240;

export default function PairFitImage({
  src,
  className = undefined,
  loading = undefined,
  onError = undefined,
}) {
  const [near, setNear] = useState(false);
  const fit = useRenderFill(near ? src : "", PAIR_FIT);
  const { ref } = fit;
  useEffect(() => {
    if (near) return undefined;
    return watchNear(ref.current, () => setNear(true), PAIR_NEAR_PX);
  }, [near, ref]);
  return (
    <img
      ref={ref}
      className={className}
      src={src}
      alt=""
      loading={loading}
      decoding="async"
      draggable={false}
      data-fit={near ? fit.mode : "wait"}
      data-fit-ready={near && fit.ready ? "true" : "false"}
      style={near && fit.mode === "fill" ? fit.style : undefined}
      onError={onError}
    />
  );
}
