import { PhotoSkeleton } from "../../../components/ui/Skeleton.jsx";
import { glyphOf } from "../poster/slot-glyphs.js";
import { usePictureRetry } from "./picture-retry.js";

/*
 * Картинка обложки с запасными выходами (12.12.2026, «фотки превью не прогружаются»): плита скелета, картинка, а когда она не доехала
 * или едет дольше терпения — знак редактора (`CoverSpare`), а не пустая или чёрная плитка. Повторы и журнал — `picture-retry.js`.
 * Разметка та же, что и прежде: плита и `<img data-photo>` — соседи, а `data-photo-own` говорит общему слушателю плиты, что повтор и
 * запасной вид — у самой картинки.
 */

/** Запасной вид: знак редактора на тёмной плите. Нарисован из кода окна и не может не загрузиться. */
export function CoverSpare({ slotId = "" }) {
  const Glyph = glyphOf(slotId);
  return (
    <span className="cover-spare" data-spare="" aria-hidden="true">
      <Glyph />
    </span>
  );
}

export default function CoverPicture({
  src,
  kind = "",
  slotId = "",
  delay = 0,
  ...image
}) {
  const picture = usePictureRetry(src, kind || slotId);
  const spared =
    picture.phase === "failed" || (picture.slow && picture.phase !== "ready");
  return (
    <>
      {!spared && <PhotoSkeleton delay={delay} />}
      {spared && <CoverSpare slotId={slotId} />}
      {picture.phase !== "failed" && picture.phase !== "waiting" && (
        <img
          key={picture.tries}
          {...image}
          data-photo=""
          data-photo-own=""
          src={src}
          alt=""
          draggable="false"
          decoding="async"
          onLoad={picture.onLoad}
          onError={picture.onError}
        />
      )}
    </>
  );
}
