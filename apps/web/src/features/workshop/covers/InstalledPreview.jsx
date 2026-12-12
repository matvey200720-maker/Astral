import { useEffect, useState } from "react";
import { PhotoSkeleton } from "../../../components/ui/Skeleton.jsx";
import { WorkshopImage } from "../../../WorkshopMedia.jsx";
import { imageIsBlank } from "./picture-blank.js";
import { usePictureRetry } from "./picture-retry.js";

/*
 * Обложка установленного мода в плитке редактора (ТЗ 44А, п. 0, 20.10.2026): «Арены — Арена GTA 5 RP excellent» стояла
 * чёрным прямоугольником. Картинка мода из каталога может не приехать (CDN, обрыв) или оказаться чёрной пустышкой, и
 * плитка тогда ничего не показывала. Теперь такая картинка уступает место обложке самого редактора (`fallback`:
 * штатный кадр зала или снимок работы), а не чернильной плашке.
 *
 * 12.12.2026: сбой сети — не приговор. Картинка повторяется с паузой (`picture-retry.js`), а пока её нет, на месте стоит `fallback`
 * (плитка не бывает пустой и чёрной); доехала — сменяет его.
 */

export default function InstalledPreview({ src, fallback, className = "", index = 0, tile = null, kind = "мод из каталога" }) {
  const [blank, setBlank] = useState(false);
  useEffect(() => setBlank(false), [src]);
  const picture = usePictureRetry(src, kind);
  const failed = !src || blank || picture.phase === "failed";
  const waiting = picture.phase === "waiting";
  /* `fallback` стоит, пока картинки мода не видно: идёт повтор, она едет дольше терпения или уже не приедет. Место у него одно на все случаи — без пересоздания. */
  const covered = failed || (picture.phase !== "ready" && (waiting || picture.tries > 0 || picture.slow));
  return (
    <>
      {!covered && <PhotoSkeleton />}
      {covered && fallback}
      {!failed && !waiting && (
        <WorkshopImage
          key={picture.tries}
          className={className}
          data-photo=""
          data-photo-own=""
          src={src}
          alt=""
          index={index}
          tile={tile}
          onError={picture.onError}
          onLoad={(event) => {
            if (!imageIsBlank(event.currentTarget)) {
              picture.onLoad();
              return;
            }
            import("./cover-journal.js")
              .then(({ noteCoverFailure }) =>
                noteCoverFailure({ kind, stage: "картинка чёрная или пустая, запасной вид", src, why: "пустой кадр" }),
              )
              .catch(() => {});
            setBlank(true);
          }}
        />
      )}
    </>
  );
}
